-- Small consistency check shared by the source and the restored database.
select count(*) from public.flyway_schema_history where success;
select count(*) from public.projects;
select count(*) from public.memberships;
select count(*) from public.runs;
select count(*) from public.run_events;
select count(*) from public.audit_events;
select count(*) from public.production_decisions;
select count(*) from public.projects p where not exists (
    select 1 from public.memberships m where m.project_id=p.id
      and m.user_id=p.owner and m.role='OWNER'
);
