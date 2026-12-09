#!/usr/bin/env bash
# Acceptance criterion (M6): 50 concurrent bookings on a 10-person slot produce exactly 10 bookings.
#
# 50 separate psql sessions, each signed in as a different member, all call book_slot() on the same
# 10-person slot at the same instant (they sleep until a shared start time). Then we count.
# Fixtures are committed (each session needs to see them) and removed at the end.
#
#   DATABASE_URL=postgres://... supabase/tests/concurrency.sh
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL}"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -X -At)
N=50
SALE=70000000-0000-0000-0000-000000000001
SELLER=70000000-0000-0000-0000-000000005e11

cleanup() {
  "${PSQL[@]}" -c "delete from public.sales where id = '$SALE';
    delete from auth.users where id::text like '70000000-0000-0000-0000-%';" >/dev/null
}
trap cleanup EXIT
cleanup

"${PSQL[@]}" <<SQL >/dev/null
insert into auth.users (id, email)
select ('70000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'concurrent' || g || '@test.local'
from generate_series(1, $N) g;
insert into auth.users (id, email) values ('$SELLER', 'concurrent-seller@test.local');
insert into public.sales (id, owner_id, title, sale_type, description, highlights, categories, status, slug,
  published_at, street, suburb, state, postcode, location, payment_methods, pricing_style, access_flags)
values ('$SALE', '$SELLER', 'Concurrency test', 'estate', 'x', '{}', '{other}', 'scheduled', 'concurrency-test',
  now() - interval '1 day', '1 Test St', 'Petersham', 'NSW', '2049', 'SRID=4326;POINT(151.15 -33.89)', '{cash}', 'priced', '{}');
insert into public.sale_days (sale_id, day_date, opens_at, closes_at, slots_enabled, slot_capacity, max_party)
values ('$SALE', (now() + interval '30 hours')::date, now() + interval '30 hours', now() + interval '36 hours', true, 10, 2);
select public.generate_slots(id) from public.sale_days where sale_id = '$SALE';
SQL

# A slot outside members' hour, so free members can book it.
SLOT=$("${PSQL[@]}" -c "select id from public.slots where sale_id = '$SALE' and not members_only order by starts_at limit 1")
START=$("${PSQL[@]}" -c "select (clock_timestamp() + interval '3 seconds')::text")

pids=()
for g in $(seq 1 $N); do
  uid="70000000-0000-0000-0000-$(printf '%012d' "$g")"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -X -At >/dev/null 2>&1 <<SQL &
select pg_sleep_until('$START');
set role authenticated;
set request.jwt.claims = '{"sub":"$uid","role":"authenticated"}';
select public.book_slot('$SLOT', 1);
SQL
  pids+=($!)
done
ok=0
for p in "${pids[@]}"; do if wait "$p"; then ok=$((ok + 1)); fi; done

booked=$("${PSQL[@]}" -c "select count(*) from public.bookings where slot_id = '$SLOT' and status = 'booked'")
people=$("${PSQL[@]}" -c "select coalesce(sum(party_size), 0) from public.bookings where slot_id = '$SLOT' and status = 'booked'")
echo "concurrency: $N sessions, $ok succeeded, $booked bookings, $people people in a 10-person slot"
if [[ "$booked" != "10" || "$people" != "10" || "$ok" != "10" ]]; then
  echo "FAIL: expected exactly 10 bookings" >&2
  exit 1
fi
echo "ok - 50 concurrent bookings on a 10-person slot make exactly 10"
