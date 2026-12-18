create table blocked (
 uid text primary key references "user"(id) on delete cascade
);
create table events (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 starts date not null,
 days integer not null check (days>0),
 zone text not null,
 closes date not null,
 public boolean not null default true,
 voting boolean not null default true,
 images boolean not null default false,
 open boolean not null default true,
 check (closes >= starts and closes - starts < days)
);
create table goals (
 id uuid primary key default gen_random_uuid(),
 uid text not null references "user"(id),
 event uuid not null references events(id),
 title text not null, step text not null,
 joined timestamptz not null default now(), archived boolean not null default false,
 unique(uid,event)
);
create unique index one_current on goals(uid) where not archived;
create table checkins (
 id uuid primary key default gen_random_uuid(),
 goal uuid not null references goals(id),
 day integer not null check(day>0),
 created timestamptz not null default now(),
 unique(goal,day)
);
create table notes (
 id uuid primary key references checkins(id),
 body text not null, photo bytea, hidden boolean default false not null
);
create table votes (
 voter text not null references "user"(id),
 goal uuid not null references goals(id),
 day integer not null,
 voted_on date not null default ((now() at time zone 'UTC')::date),
 foreign key(goal,day) references checkins(goal,day),
 primary key(voter,voted_on)
);
create index vote_target on votes(goal);
create table categories (id serial primary key, title text unique not null);
insert into categories(title) values ('Общее'),('Спорт'),('Учёба'),('Творчество'),('Привычки');
create table topics (
 id uuid primary key default gen_random_uuid(), uid text not null references "user"(id),
 title text not null, body text not null, category integer not null references categories(id),
 created timestamptz default now() not null, hidden boolean default false not null
);
create table posts (
 id uuid primary key default gen_random_uuid(), uid text not null references "user"(id),
 topic uuid not null references topics(id), body text not null,
 created timestamptz default now() not null, hidden boolean default false not null
);
create index topic_replies on posts(topic, created);
create table comments (
 id uuid primary key default gen_random_uuid(), uid text not null references "user"(id),
 note uuid not null references notes(id), body text not null,
 created timestamptz default now() not null, hidden boolean default false not null
);
create index note_replies on comments(note, created);
create table reports (
 id uuid primary key default gen_random_uuid(), uid text not null references "user"(id),
 kind text not null, target uuid not null, reason text not null,
 created timestamptz default now() not null, resolved boolean not null default false,
 unique(uid,target)
);
create table audit (
 id bigserial primary key, uid text not null references "user"(id),
 action text not null, target text not null, created timestamptz default now() not null
);
create table limits (
 uid text primary key, since timestamptz not null default now(), hits integer not null
);

create view members as
select u.id,u.name from "user" u where u."emailVerified" and not exists(select 1 from blocked b where b.uid=u.id);

create view schedule as select e.*, (now() at time zone zone)::date - starts + 1 as today,
 (now() at time zone zone)::date between starts and closes and open as accepting
 from events e;
create view profiles as
select g.*,u.name,e.today,e.zone,e.days,e.starts,e.voting,e.images,e.public,
 (g.joined at time zone e.zone)::date - e.starts + 1 as first_day,
 (select count(*)::int from checkins c where c.goal=g.id) as done,
 exists(select from checkins c where c.goal=g.id and c.day=e.today) as active,
 (select count(*)::int from votes v join members m on v.voter=m.id where v.goal=g.id) as votes
 from goals g join members u on g.uid=u.id join schedule e on g.event=e.id;
create view board as
select *, row_number() over(order by done desc,joined,id)::int as rank,
 case when voting then row_number() over(order by voting desc,votes desc,joined,id)::int end as vrank
 from profiles where not archived and public;
create view discussions as
select t.*,m.name,k.title as section,r.replies,greatest(t.created,r.latest) as activity
 from topics t join members m on m.id=t.uid join categories k on t.category=k.id
 cross join lateral (select count(*)::int as replies,max(p.created) as latest from posts p join members a on a.id=p.uid where p.topic=t.id and not p.hidden) r
 where not t.hidden;
