alter table goals add column direction text not null default 'discipline'
  check (direction in ('body', 'mind', 'discipline', 'connection'));

-- Only classify existing fixtures. Earlier personal goals keep the default.
update goals g set direction = case
  when g.uid in ('sample-0','sample-5') then 'body'
  when g.uid in ('sample-2','sample-3','sample-4','sample-6') then 'mind'
  else 'discipline' end
from "user" u where g.uid=u.id and u.email=g.uid || '@example.invalid'
  and g.uid ~ '^sample-[0-8]$';

-- The first check-in of a UTC date earns experience, including archived goals.
create view earned_days as
select distinct on (g.uid, (c.created at time zone 'UTC')::date)
  g.uid, (c.created at time zone 'UTC')::date as earned_on, g.direction, c.id as checkin
from goals g join checkins c on c.goal = g.id
order by g.uid, (c.created at time zone 'UTC')::date, c.created, c.id;
