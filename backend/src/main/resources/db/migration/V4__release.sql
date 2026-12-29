create table production_decisions (
    id bigint generated always as identity primary key,
    run_id varchar(36) not null references runs(id),
    image_digest varchar(71) not null,
    commit_hash varchar(40) not null,
    approved boolean not null,
    actor varchar(255) not null,
    decided_at varchar(40) not null
);
create index release_decisions_by_run on production_decisions(run_id, id);
