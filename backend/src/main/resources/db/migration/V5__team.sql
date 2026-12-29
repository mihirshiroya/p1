create table project_limits (
    project_id varchar(36) primary key references projects(id) on delete cascade,
    monthly_runs integer not null check (monthly_runs between 0 and 100000),
    timeline_days integer not null check (timeline_days = 0 or timeline_days between 7 and 3650)
);
create index project_runs_by_date on runs(project_id, created_at);

create table project_tokens (
    id varchar(36) primary key,
    project_id varchar(36) not null references projects(id) on delete cascade,
    label varchar(64) not null,
    token_hash varchar(64) not null unique,
    created_at bigint not null,
    expires_at bigint not null,
    revoked_at bigint,
    last_used_at bigint
);
create index project_tokens_by_project on project_tokens(project_id, expires_at);
