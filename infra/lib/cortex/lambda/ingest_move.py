"""Step Functions task: start moving a document to another pin, or to or from the whole organisation.

Started by the web app (cortex-move state machine), usually from Cortex's own
suggestion ("looks like registry rules: move to Protocols"). The admitted file is
copied into the intake bucket at its new key, with its SHA-256 and metadata, so
it goes through the same scan, admission, parsing and labelling as any upload.
The state machine then removes the document from its old place (ingest_remove).

An upload waiting in its project's inbox has been scanned, parsed and labelled
already, so filing it copies nothing into intake: the result says `direct`, and
the state machine admits it at its new key, moves its label and passages there
(ingest_admit, ingest_label and ingest_chunk, action=place), then removes it from
the inbox.
"""

import json
import os

from ownership import NotAllowed, is_inbox, move_target

_s3 = None


def s3():
    global _s3
    if _s3 is None:
        import boto3

        _s3 = boto3.client("s3")
    return _s3


def _exists(bucket, key):
    try:
        s3().head_object(Bucket=bucket, Key=key)
    except s3().exceptions.ClientError as error:
        if error.response.get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
            return False
        raise
    return True


def _filed_from(bucket, key):
    """The inbox key a document was filed from (its metadata's filed_from), or None."""
    try:
        body = s3().get_object(Bucket=bucket, Key=f"{key}.metadata.json")["Body"].read()
    except s3().exceptions.NoSuchKey:
        return None
    return ((json.loads(body) or {}).get("metadataAttributes") or {}).get("filed_from")


def handler(event, _context):
    source, target = move_target(event)
    knowledge, intake = os.environ["KNOWLEDGE_BUCKET"], os.environ["INTAKE_BUCKET"]
    if not _exists(knowledge, source):
        raise NotAllowed(f"{source} is not in Cortex.")
    direct = is_inbox(source)
    # A filing that stopped half way (admitted at the new key, label or passages not
    # moved yet) may run again; anything else already at the target is refused.
    if direct and _filed_from(knowledge, target) == source and not _exists(intake, target):
        return _result(event, source, target, direct)
    if _exists(knowledge, target) or _exists(intake, target):
        raise NotAllowed(f"There is already a document at {target}.")
    if direct:
        return _result(event, source, target, direct)
    s3().copy_object(
        Bucket=intake,
        Key=target,
        CopySource={"Bucket": knowledge, "Key": source},
        MetadataDirective="COPY",
        # The copy gets the file's SHA-256 as its checksum, as a browser upload does.
        ChecksumAlgorithm="SHA256",
    )
    return _result(event, source, target, direct)


def _result(event, source, target, direct):
    return {
        "key": source,
        "to_key": target,
        "direct": direct,
        "tenant_id": event["tenant_id"],
        "project_id": event["project_id"],
        "requested_by": event.get("requested_by"),
    }
