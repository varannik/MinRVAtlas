import "server-only";

import {
  GetItemCommand,
  TransactWriteItemsCommand,
  TransactionCanceledException,
  type AttributeValue,
  type DynamoDBClient,
} from "@aws-sdk/client-dynamodb";

import { filingProblem } from "@/lib/cortex/uploads";
import { settledTasks, type JourneyAction, type JourneyRecord, type Outcome, type Tasks } from "./engine";
import { scenarioOrNew } from "@/lib/atlas/scenarios.server";
import { planOf } from "./steps";
import { journeySummary } from "./summary";
import type { JourneyScenario, StepId } from "./types";

/**
 * A project's journey in the Cortex journeys table (infra/lib/cortex/core-stack.ts).
 *
 *   pk TENANT#<tenant>#PROJECT#<project>
 *     sk JOURNEY            where the project stands: current step, periods closed, every task, version,
 *                           and `summary` (summary.ts), which Cortex's journey___status tool reads
 *     sk CHANGE#<version>   one per change: what was done to which task, by whom, when
 *
 * The client comes from the tenant session (intake.server.ts projectDynamo), whose
 * IAM policy allows only keys starting with its own tenant and project.
 */

export interface StoredJourney extends JourneyRecord {
  /** 0 until the first change is saved. */
  version: number;
  /** False while the project still shows its starting point (nothing saved yet). */
  stored: boolean;
  /** The review scenario an unsaved project starts from; its first save records it. */
  startedFrom?: string;
  updatedAt?: string;
}

/** Someone else saved a change first. The current journey comes with it. */
export class JourneyConflict extends Error {
  constructor(readonly current: StoredJourney) {
    super("Someone else changed this journey just now. It shows their change; try yours again.");
  }
}

const JOURNEY_SK = "JOURNEY";
const VALUE_IN_CHANGE = 500;

export function journeyKey(tenantId: string, projectId: string): string {
  return `TENANT#${tenantId}#PROJECT#${projectId}`;
}

export function changeKey(version: number): string {
  return `CHANGE#${String(version).padStart(8, "0")}`;
}

/** Where a project with nothing saved starts: its review scenario if it has one, else a new project. */
/** Where a journey with nothing saved yet begins: its scenario in the Atlas table, else an empty project. */
export async function startingPoint(projectId: string): Promise<StoredJourney> {
  return startingFrom(await scenarioOrNew(projectId));
}

/** A journey at a scenario's starting point, not saved yet. */
export function startingFrom(scenario: JourneyScenario): StoredJourney {
  return {
    current: scenario.current,
    laps: scenario.laps,
    tasks: structuredClone(scenario.seed),
    version: 0,
    stored: false,
    startedFrom: scenario.id,
  };
}

function fromItem(item: Record<string, AttributeValue>): StoredJourney {
  return {
    current: item.current.S as StepId,
    laps: Number(item.laps.N),
    tasks: settledTasks(JSON.parse(item.tasks.S ?? "{}") as Tasks),
    version: Number(item.version.N),
    stored: true,
    updatedAt: item.updatedAt?.S,
  };
}

export async function loadJourney(
  dynamo: DynamoDBClient,
  table: string,
  tenantId: string,
  projectId: string,
): Promise<StoredJourney> {
  const { Item } = await dynamo.send(
    new GetItemCommand({
      TableName: table,
      Key: { pk: { S: journeyKey(tenantId, projectId) }, sk: { S: JOURNEY_SK } },
      ConsistentRead: true,
    }),
  );
  return Item ? fromItem(Item) : await startingPoint(projectId);
}

/**
 * What the change record keeps of an action: enough to audit it, never a whole draft.
 * It names the task, its step and the registry rule it answers, so the graph writer
 * (infra/lib/cortex/lambda/graph_writer.py, fed by the table's stream) needs nothing else.
 */
export function changeRecord(action: JourneyAction, outcome: Outcome) {
  const record: Record<string, AttributeValue> = { action: { S: action.action } };
  if ("taskId" in action) {
    record.taskId = { S: action.taskId };
    const task = planOf(outcome.record.tasks).taskById[action.taskId];
    if (task) {
      record.label = { S: task.label };
      record.step = { S: task.step };
      if (task.rule) record.rule = { S: task.rule };
    }
    const state = outcome.record.tasks[action.taskId];
    if (state) record.status = { S: state.status };
    if (state?.note) record.note = { S: state.note.slice(0, VALUE_IN_CHANGE) };
  }
  if (action.action === "answer") {
    if (action.value !== undefined) record.value = { S: action.value.slice(0, VALUE_IN_CHANGE) };
    if (action.files) record.files = { S: JSON.stringify(action.files) };
  }
  if (action.action === "send" || action.action === "reply") {
    // Which revision went, or what the registry answered on it. A reply's files go in
    // `replyFiles`, not `files`: the graph writer links `files` as the task's documents.
    const exchange = outcome.record.tasks[action.taskId]?.registry;
    if (exchange) record.revision = { N: String(exchange.revision) };
  }
  if (action.action === "reply") {
    record.outcome = { S: action.outcome };
    if (action.note) record.replyNote = { S: action.note.slice(0, VALUE_IN_CHANGE) };
    if (action.files) record.replyFiles = { S: JSON.stringify(action.files) };
  }
  if (action.action === "advance") record.step = { S: outcome.record.current };
  return record;
}

/**
 * The answers of a practice journey a new project can keep. A document given in
 * practice never reached Cortex, so a task answered with one starts again on the
 * project (spreadsheets, kept by name, stay).
 */
export function importableTasks(tasks: Tasks, tenantId: string, projectId: string): { tasks: Tasks; dropped: string[] } {
  const kept: Tasks = {};
  const dropped: string[] = [];
  for (const [id, task] of Object.entries(tasks)) {
    if (!task) continue;
    if (task.files?.some((file) => filingProblem(file, tenantId, projectId))) dropped.push(id);
    else kept[id] = task;
  }
  return { tasks: kept, dropped };
}

/**
 * The first journey of a project just created from a practice journey: the person's
 * answers become the project's, saved as version 1 with a start record (scenario "new")
 * and an import record that names where they came from. Refused if the project already
 * has a journey.
 */
export async function importJourney(
  dynamo: DynamoDBClient,
  table: string,
  input: { tenantId: string; projectId: string; by: string; record: JourneyRecord; from: string; now: string },
): Promise<StoredJourney> {
  const pk = journeyKey(input.tenantId, input.projectId);
  const { record } = input;
  const answers = Object.values(record.tasks).filter((task) => task?.status && task.status !== "open").length;
  const change = (version: number, item: Record<string, AttributeValue>) => ({
    Put: {
      TableName: table,
      Item: { pk: { S: pk }, sk: { S: changeKey(version) }, ...item, version: { N: String(version) }, by: { S: input.by }, at: { S: input.now } },
      ConditionExpression: "attribute_not_exists(pk)",
    },
  });
  try {
    await dynamo.send(
      new TransactWriteItemsCommand({
        TransactItems: [
          {
            Put: {
              TableName: table,
              Item: {
                pk: { S: pk },
                sk: { S: JOURNEY_SK },
                current: { S: record.current },
                laps: { N: String(record.laps) },
                tasks: { S: JSON.stringify(record.tasks) },
                summary: { S: JSON.stringify(journeySummary(record)) },
                version: { N: "1" },
                updatedAt: { S: input.now },
                updatedBy: { S: input.by },
              },
              ConditionExpression: "attribute_not_exists(pk)",
            },
          },
          change(0, { action: { S: "start" }, scenario: { S: "new" } }),
          change(1, { action: { S: "import" }, from: { S: input.from.slice(0, VALUE_IN_CHANGE) }, answers: { N: String(answers) } }),
        ],
      }),
    );
  } catch (error) {
    if (error instanceof TransactionCanceledException) {
      throw new JourneyConflict(await loadJourney(dynamo, table, input.tenantId, input.projectId));
    }
    throw error;
  }
  return { ...record, version: 1, stored: true, updatedAt: input.now };
}

/**
 * Save the journey a change produced, and its change record, in one transaction.
 * It succeeds only if nobody saved since `from` was read.
 */
export async function saveJourney(
  dynamo: DynamoDBClient,
  table: string,
  input: { tenantId: string; projectId: string; by: string; from: StoredJourney; action: JourneyAction; outcome: Outcome; now: string },
): Promise<StoredJourney> {
  const pk = journeyKey(input.tenantId, input.projectId);
  const version = input.from.version + 1;
  const { record } = input.outcome;
  try {
    await dynamo.send(
      new TransactWriteItemsCommand({
        TransactItems: [
          {
            Put: {
              TableName: table,
              Item: {
                pk: { S: pk },
                sk: { S: JOURNEY_SK },
                current: { S: record.current },
                laps: { N: String(record.laps) },
                tasks: { S: JSON.stringify(record.tasks) },
                summary: { S: JSON.stringify(journeySummary(record)) },
                version: { N: String(version) },
                updatedAt: { S: input.now },
                updatedBy: { S: input.by },
              },
              ...(input.from.stored
                ? { ConditionExpression: "version = :from", ExpressionAttributeValues: { ":from": { N: String(input.from.version) } } }
                : { ConditionExpression: "attribute_not_exists(pk)" }),
            },
          },
          // The first save also records what the journey started from (a review
          // scenario's answers are saved with it, so the record says where they came from).
          ...(input.from.stored
            ? []
            : [
                {
                  Put: {
                    TableName: table,
                    Item: {
                      pk: { S: pk },
                      sk: { S: changeKey(0) },
                      action: { S: "start" },
                      scenario: { S: input.from.startedFrom ?? "new" },
                      version: { N: "0" },
                      by: { S: input.by },
                      at: { S: input.now },
                    },
                    ConditionExpression: "attribute_not_exists(pk)",
                  },
                },
              ]),
          {
            Put: {
              TableName: table,
              Item: {
                pk: { S: pk },
                sk: { S: changeKey(version) },
                ...changeRecord(input.action, input.outcome),
                version: { N: String(version) },
                by: { S: input.by },
                at: { S: input.now },
              },
              ConditionExpression: "attribute_not_exists(pk)",
            },
          },
        ],
      }),
    );
  } catch (error) {
    if (error instanceof TransactionCanceledException) {
      throw new JourneyConflict(await loadJourney(dynamo, table, input.tenantId, input.projectId));
    }
    throw error;
  }
  return { ...record, version, stored: true, updatedAt: input.now };
}
