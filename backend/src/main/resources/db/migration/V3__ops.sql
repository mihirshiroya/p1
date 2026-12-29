create table notification_preferences (
    project_id varchar(36) not null,
    user_id varchar(255) not null,
    approvals boolean not null,
    questions boolean not null,
    failures boolean not null,
    budget boolean not null,
    read_through bigint not null default 0,
    primary key(project_id, user_id),
    foreign key(project_id, user_id) references memberships(project_id, user_id) on delete cascade
);

create table incidents (
    id varchar(36) primary key,
    project_id varchar(36) not null references projects(id) on delete cascade,
    fingerprint varchar(64) not null,
    summary text not null,
    steps text not null,
    expected text not null,
    hits integer not null,
    last_seen varchar(40) not null,
    unique(project_id, fingerprint)
);

create table incident_occurrences (
    incident_id varchar(36) not null references incidents(id) on delete cascade,
    run_id varchar(36) not null references runs(id),
    request_key varchar(90) not null,
    event_id bigint unique references run_events(id),
    observed_at varchar(40) not null,
    primary key(run_id, request_key)
);

create table maintenance_tickets (
    id varchar(36) primary key,
    incident_id varchar(36) not null unique references incidents(id) on delete cascade,
    scenario text not null,
    created_at varchar(40) not null,
    patch_run_id varchar(36) unique references runs(id)
);
