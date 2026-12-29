create table runs (
    id varchar(36) primary key,
    project_id varchar(36) not null references projects(id),
    request_key varchar(150) not null,
    name text not null,
    brief text not null,
    status varchar(32) not null,
    agent varchar(32) not null,
    checkpoint text not null,
    generation integer not null default 0,
    claimed_until bigint not null default 0,
    claim_token varchar(36),
    spent_cents bigint not null default 0 check (spent_cents >= 0),
    created_at varchar(40) not null,
    updated_at varchar(40) not null,
    unique (project_id, request_key)
);
create index run_queue on runs (status, claimed_until);
create table run_events (
    id bigint generated always as identity primary key,
    run_id varchar(36) not null references runs(id),
    agent varchar(32) not null,
    status varchar(32) not null,
    message text not null,
    occurred_at varchar(40) not null
);
create index run_events_by_run on run_events(run_id, id);
create table revision_index (
    id varchar(36) primary key,
    run_id varchar(36) not null references runs(id)
);
