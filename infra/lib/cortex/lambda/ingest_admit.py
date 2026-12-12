"""Step Functions task: admit one scanned upload into the knowledge bucket.

Runs after GuardDuty reports NO_THREATS_FOUND on an intake object. The scope
(shared, tenant or project) comes from where the file was uploaded, and is
checked against the tenancy table. The document and its metadata file are
written by this function only; nobody else can write the knowledge bucket.

action=place: a person filed an upload out of its project's inbox (move state
machine). The admitted copy, already scanned and parsed, is copied to its new
key in the knowledge bucket with metadata for its new place; nothing goes back
through intake, so the file is not scanned or parsed again.
"""

import hashlib
import json
import os
import uuid

import access
import ownership
import tenancy

_s3 = None


class Rejected(Exception):
    """The upload is not admitted. Step Functions catches this by name."""


def s3():
    global _s3
    if _s3 is None:
        import boto3

        _s3 = boto3.client("s3")
    return _s3


def _require_tenancy(scope):
    if scope["scope"] == "shared":
        return
    meta = tenancy.tenant(scope["tenant_id"]) or {}
    if meta.get("status") != "active":
        raise Rejected(f"Tenant {scope['tenant_id']} is not active on Cortex.")
    if scope["scope"] == "project" and not tenancy.project(scope["tenant_id"], scope["project_id"]):
        raise Rejected(f"Project {scope['project_id']} is not registered for tenant {scope['tenant_id']}.")


def document_id(intake_bucket, key, fingerprint):
    """Same file at the same key gives the same doc id; a changed file gives a new one."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"s3://{intake_bucket}/{key}#{fingerprint}"))


def _sidecar(bucket, key):
    try:
        body = s3().get_object(Bucket=bucket, Key=f"{key}.metadata.json")["Body"].read()
    except s3().exceptions.NoSuchKey:
        return {}
    return (json.loads(body) or {}).get("metadataAttributes") or {}


def place(event):
    """File an upload out of its project's inbox: admit it at its new key, as an upload
    there would be (same doc id), from the copy already admitted in the inbox."""
    try:
        source, target = ownership.move_target(event)
    except ownership.NotAllowed as error:
        raise Rejected(str(error)) from None
    if not ownership.is_inbox(source):
        raise Rejected(f"{source} is not waiting to be filed.")
    scope = access.key_scope(target)
    _require_tenancy(scope)
    knowledge = os.environ["KNOWLEDGE_BUCKET"]
    admitted = _sidecar(knowledge, source)
    if not admitted.get("doc_id"):
        raise Rejected(f"{source} is not in Cortex.")
    checksum = admitted.get("checksum_sha256")
    fingerprint = checksum or hashlib.sha256(str(admitted["doc_id"]).encode()).hexdigest()
    doc_id = document_id(os.environ["INTAKE_BUCKET"], target, fingerprint)
    s3().copy_object(
        Bucket=knowledge,
        Key=target,
        CopySource={"Bucket": knowledge, "Key": source},
        MetadataDirective="COPY",
        ChecksumAlgorithm="SHA256",
    )
    metadata = {**scope, "doc_id": doc_id, "source_key": target, "checksum_sha256": checksum, "filed_from": source}
    s3().put_object(
        Bucket=knowledge,
        Key=f"{target}.metadata.json",
        Body=json.dumps(access.sidecar(metadata)).encode(),
        ContentType="application/json",
    )
    return {"doc_id": doc_id, "key": target, **scope}


def handler(event, _context):
    if event.get("action") == "place":
        return place(event)
    bucket, key = event["bucket"], event["key"]
    try:
        scope = access.key_scope(key)
    except ValueError as error:
        raise Rejected(str(error)) from None
    _require_tenancy(scope)

    version = {"VersionId": event["versionId"]} if event.get("versionId") else {}
    head = s3().head_object(Bucket=bucket, Key=key, ChecksumMode="ENABLED", **version)
    fingerprint = head.get("ChecksumSHA256") or hashlib.sha256(head.get("ETag", "").encode()).hexdigest()
    doc_id = document_id(bucket, key, fingerprint)
    target = os.environ["KNOWLEDGE_BUCKET"]
    s3().copy_object(
        Bucket=target,
        Key=key,
        CopySource={"Bucket": bucket, "Key": key, **version},
        MetadataDirective="COPY",
    )
    metadata = {**scope, "doc_id": doc_id, "source_key": key, "checksum_sha256": head.get("ChecksumSHA256")}
    s3().put_object(
        Bucket=target,
        Key=f"{key}.metadata.json",
        Body=json.dumps(access.sidecar(metadata)).encode(),
        ContentType="application/json",
    )
    return {"doc_id": doc_id, "key": key, **scope}
