# Backup and Recovery

## Status

**Open operational plan.** The local database can be migrated and reseeded; production backup frequency, retention, encryption, RPO/RTO, media recovery, and restore ownership are not approved.

## Required plan

Define encrypted database and object-media backups, access separation, retention, restore verification, migration compatibility, reconciliation counts, recovery communications, and evidence storage. Restore tests must verify both PostgreSQL records and media references before live vendor data is accepted.

## Current boundary

Migration transactions can roll back a failed migration. This is not a database restore and does not establish production recoverability. Demo fixtures are synthetic and must not be used as a substitute for recovery rehearsal.

## Traceability

SRS §§10.2, 14, 16–17; OD-014–015; ODP-0008; TODO-0009–0010, TODO-0026, TODO-0091, TODO-0104, TODO-0117.
