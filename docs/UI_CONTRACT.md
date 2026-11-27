# CELTM UI contract

The approved frontend is the presentation contract. Backend work must populate its existing components rather than replace pages with generic forms or metric grids.

- Preserve the approved navigation names and order, student hero/avatar, bento dashboard, calendar, activity chart, learning progress, and page layouts.
- Restore existing components when integrating data. Do not remove widgets because data is initially empty; use honest empty states within their existing space.
- Do not introduce fabricated students, scores, placements, activity or publications. Only the explicitly requested sample assessment/practice curriculum is seeded.
- Preserve institutional assignment, material, assessment and review layouts. Practice reviews use the existing assignment review queue.
- A redesign requires a new explicit user request. Backend integration and performance improvements alone do not authorize one.

## Performance changes

Connection setup now runs once per pooled database connection. Independent portal reads are pipelined. Auth HTTP connections are reused, and duplicate in-flight frontend loads are coalesced.

Evidence saves its selected career and evidence together. Assessment choices update locally immediately; background saves are serialized and coalesced. Submission sends all final answers in one server transaction, and portal refresh runs afterwards in the background. Authorization, server deadlines and immutable submitted attempts remain enforced.

Measured learner database read time: previously 1.581-1.677 seconds; subsequently 0.280-0.303 seconds. These are local database-path measurements, not full browser latency or a production SLA. File size, external GitHub responses, authentication and network latency still affect total time.

Freshness curves retain the approved design but are labelled illustrative. They do not lower saved readiness scores. Career-fit previews use the same capped dimension-ratio approach as the backend.

Validation: production frontend build passed; 11 backend integration tests passed; browser student flow and all nine institution pages passed. The institution browser check also submits a practice review through the existing rubric dialog and verifies the persisted score. Browser tests use test-only identity overrides with real transactional API/database handlers; they do not measure live Supabase Auth latency.

The current UI, including subsequently supplied super-admin and staff screens, remains authoritative. Integrate functionality into those exact layouts. Existing Student/Teacher controls may navigate to the corresponding entry point; do not redesign or remove them during backend work. Super-admin access remains a separate URL with separate authentication.
