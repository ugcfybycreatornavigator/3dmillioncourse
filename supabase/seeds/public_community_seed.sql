-- 3dmillionaire Public Community starter discussions (36 posts + 45 replies)
--
-- IMPORTANT:
-- 1. This is an OPTIONAL seed script, NOT an automatic migration.
-- 2. It ONLY inserts into `scope = 'public'` (never touches the private Student Community or Announcements).
-- 3. It does NOT create fake `auth.users` accounts or fake passwords.
-- 4. Set `v_author_id` below to your own community/team user UUID from `public.profiles`
--    (or leave it NULL to fall back to the earliest existing profile).
-- 5. Safe to re-run: uses deterministic UUIDs with `ON CONFLICT DO NOTHING`.
--
-- To run: paste into Supabase Dashboard -> SQL Editor -> Run.
-- To remove all seeded rows later:
--   DELETE FROM public.posts WHERE id::text LIKE 'c0000000-0000-4000-8000-%';

do $$
declare
  v_author_id uuid := null; -- Optional: replace with a specific profiles.id UUID
  v_now timestamptz := now();
begin
  if v_author_id is null then
    select id into v_author_id
    from public.profiles
    order by created_at asc
    limit 1;
  end if;

  if v_author_id is null then
    raise exception 'No profile found in public.profiles. Sign up at least one account first (or set v_author_id).';
  end if;

  -- 36 public community posts (Questions, Discussion, Wins)
  insert into public.posts (id, user_id, title, body, category, scope, image_path, video_path, created_at)
  values
    ('c0000000-0000-4000-8000-000000000001', v_author_id, 'Best beginner 3D printer under ₹25k right now?', 'Comparing options for starting at home. Is it better to spend slightly more for auto bed leveling and enclosed reliability, or learn manual leveling on a budget machine first?', 'Questions', 'public', null, null, v_now - interval '2 hours'),
    ('c0000000-0000-4000-8000-000000000002', v_author_id, 'First batch of desk organizers printed clean!', 'Used Bento Builder to size a 3x2 cable and SD-card tray for my studio desk. Zero warping on textured PEI and the compartments fit snug. Going to list a few variations for local orders.', 'Wins', 'public', null, null, v_now - interval '6 hours'),
    ('c0000000-0000-4000-8000-000000000003', v_author_id, 'Matte PLA vs PETG for desk accessories?', 'I like how clean matte PLA looks in photos, but some customers keep trays near laptops or windows in Indian summers. How are you deciding which filament to use per product?', 'Questions', 'public', null, null, v_now - interval '11 hours'),
    ('c0000000-0000-4000-8000-000000000004', v_author_id, 'How are you pricing small 3D-printed gifts?', 'After checking Print Cost, I realized I was completely forgetting electricity, packaging boxes, and failed print buffer. Do you aim for 2.5x or 3x total landed cost when selling on Instagram?', 'Discussion', 'public', null, null, v_now - interval '18 hours'),
    ('c0000000-0000-4000-8000-000000000005', v_author_id, 'Stringing on white PLA even after lowering temp', 'My grey and black spools print fine at 200°C, but this white roll leaves thin wisps everywhere. Nozzle is clean. Could it just be moisture straight out of the bag?', 'Questions', 'public', null, null, v_now - interval '1 day 2 hours'),
    ('c0000000-0000-4000-8000-000000000006', v_author_id, 'Got my first paid order from a local cafe!', 'Nothing huge — just 12 custom QR table stands and a napkin holder — but seeing a real customer pay and ask for another set next week feels awesome.', 'Wins', 'public', null, null, v_now - interval '1 day 9 hours'),
    ('c0000000-0000-4000-8000-000000000007', v_author_id, 'Packaging tips so thin prints do not snap in transit?', 'Sending phone stands and keychains by courier soon. Bubble wrap alone feels risky for sharp edges. Are corrugated sleeves or custom cardboard inserts worth the extra ₹15–20?', 'Questions', 'public', null, null, v_now - interval '2 days'),
    ('c0000000-0000-4000-8000-000000000008', v_author_id, 'Do you run prints overnight?', 'Still a little nervous leaving the printer going while I sleep. What safety checks or cameras do you keep before trusting overnight jobs?', 'Discussion', 'public', null, null, v_now - interval '2 days 7 hours'),
    ('c0000000-0000-4000-8000-000000000009', v_author_id, 'Indian filament brands you actually trust for repeat orders?', 'Colour consistency matters once you have repeat buyers. Which brands have given you reliable diameter tolerance and minimal tangles lately?', 'Questions', 'public', null, null, v_now - interval '3 days'),
    ('c0000000-0000-4000-8000-000000000010', v_author_id, 'Simple rule that saved me half my failed prints', 'I stopped skipping the warm-up wash with plain dish soap once a week. IPA alone just smears finger oils around on textured plates. First-layer success shot way up.', 'Discussion', 'public', null, null, v_now - interval '3 days 8 hours'),
    ('c0000000-0000-4000-8000-000000000011', v_author_id, '0.4mm vs 0.6mm nozzle for selling planters?', 'A 0.6mm nozzle cuts print time almost in half for vases and planters, and the chunky layer lines actually look intentional with matte filament. Anyone running 0.6 full-time?', 'Questions', 'public', null, null, v_now - interval '4 days'),
    ('c0000000-0000-4000-8000-000000000012', v_author_id, 'Built my first 3-product catalog PDF for B2B gifting', 'Kept it super minimal: one desk organizer, one phone stand, one coaster set with MOQ pricing at 25/50/100 units. Sent to 10 offices today — already have 2 replies asking for samples.', 'Wins', 'public', null, null, v_now - interval '4 days 10 hours'),
    ('c0000000-0000-4000-8000-000000000013', v_author_id, 'How do you handle monsoon humidity with filament?', 'In coastal cities PLA gets brittle in 2 weeks if left on the spool holder. Are cheap airtight food containers + rechargeable silica gel enough without buying an active dryer?', 'Questions', 'public', null, null, v_now - interval '5 days'),
    ('c0000000-0000-4000-8000-000000000014', v_author_id, 'Z-seam placement on cylindrical holders', 'Using Aligned works okay on vases, but on ribbed pen holders it still leaves a line. Scarf seam helped a lot — curious what settings everyone else uses.', 'Discussion', 'public', null, null, v_now - interval '5 days 12 hours'),
    ('c0000000-0000-4000-8000-000000000015', v_author_id, 'Is charging for custom text/logo setup fair?', 'A buyer wants just 3 personalized stands with different names. It only takes 5 minutes to edit in CAD, but switching files and test slicing adds friction. Flat fee or higher unit price?', 'Questions', 'public', null, null, v_now - interval '6 days'),
    ('c0000000-0000-4000-8000-000000000016', v_author_id, 'Cleanest free way to photograph dark prints?', 'Black and dark charcoal parts lose detail on phone cameras. Shooting near a window with a single white chart paper reflector behind made a huge difference for me.', 'Discussion', 'public', null, null, v_now - interval '6 days 14 hours'),
    ('c0000000-0000-4000-8000-000000000017', v_author_id, 'Anyone selling spare parts for home appliances?', 'Knob replacements, washing machine clips, curtain brackets — small functional prints seem to have way less competition than decorative vases. Has anyone tested this niche?', 'Discussion', 'public', null, null, v_now - interval '7 days'),
    ('c0000000-0000-4000-8000-000000000018', v_author_id, 'Best infill pattern for strong brackets without wasting filament?', 'Switched from Grid to Gyroid at 20% with 4 walls and the brackets feel rock solid while cutting scraping noise on fast travel moves.', 'Wins', 'public', null, null, v_now - interval '7 days 11 hours'),
    ('c0000000-0000-4000-8000-000000000019', v_author_id, 'Corners lifting on big flat trays even with bed at 60°C', 'Printing a 200x160mm tray and the back-left corner curls after layer 8. Room has a ceiling fan on low. Would turning the fan off and adding mouse-ear brims fix it?', 'Questions', 'public', null, null, v_now - interval '8 days'),
    ('c0000000-0000-4000-8000-000000000020', v_author_id, 'Checking STL files before quoting customers', 'Ran a client file through 3D Studio before agreeing to a 4-hour print and caught a weird scale issue (inches exported as mm). Saved an entire wasted spool.', 'Wins', 'public', null, null, v_now - interval '8 days 15 hours'),
    ('c0000000-0000-4000-8000-000000000021', v_author_id, 'How many spare nozzles and parts do you keep on hand?', 'Starting to get weekend deadlines and realized a clogged nozzle or torn silicone sock could stop everything for 3 days while waiting on delivery.', 'Questions', 'public', null, null, v_now - interval '9 days'),
    ('c0000000-0000-4000-8000-000000000022', v_author_id, 'Do customers actually notice 0.16mm vs 0.20mm layer height?', 'On functional organizers and stands, almost nobody can tell past arm''s length, yet 0.16 adds a lot of machine hours. Where do you draw the line?', 'Discussion', 'public', null, null, v_now - interval '9 days 12 hours'),
    ('c0000000-0000-4000-8000-000000000023', v_author_id, 'What is your go-to way to remove stubborn tree supports?', 'Under small overhangs the supports fuse slightly too tightly. Increasing top Z distance by one layer height helped, anything else worth tweaking?', 'Questions', 'public', null, null, v_now - interval '10 days'),
    ('c0000000-0000-4000-8000-000000000024', v_author_id, 'Made my first repeat customer this month', 'Someone who bought a headphone hook in October came back for 4 more as gifts for their office team. Word of mouth beats chasing random viral reels.', 'Wins', 'public', null, null, v_now - interval '10 days 16 hours'),
    ('c0000000-0000-4000-8000-000000000025', v_author_id, 'Should I buy a second identical printer or upgrade to a different model?', 'Hitting 10–12 hours/day on one machine. Having two identical printers makes spare parts and slicer profiles super simple — feels smarter than mixing brands.', 'Discussion', 'public', null, null, v_now - interval '11 days'),
    ('c0000000-0000-4000-8000-000000000026', v_author_id, 'Quick check on commercial licensing for downloaded STLs', 'Seeing a lot of cool designs online, and people often forget many free models are non-commercial only. Always checking CC licenses before listing anything for sale.', 'Discussion', 'public', null, null, v_now - interval '11 days 18 hours'),
    ('c0000000-0000-4000-8000-000000000027', v_author_id, 'Best glue for joining two-part PLA prints cleanly?', 'Tried cheap superglue once and it left white frosting around the seam. Gel CA glue or 2-part epoxy for load-bearing joints?', 'Questions', 'public', null, null, v_now - interval '12 days'),
    ('c0000000-0000-4000-8000-000000000028', v_author_id, 'Managing printer noise in a small bedroom setup', 'Put a heavy concrete paver with a foam mat underneath the printer and resonance dropped noticeably. Huge relief for evening prints.', 'Wins', 'public', null, null, v_now - interval '12 days 14 hours'),
    ('c0000000-0000-4000-8000-000000000029', v_author_id, 'How are you taking payments for custom orders?', '50% advance before slicing/printing and 50% before dispatch seems fair so you do not get stuck with someone''s custom name stand. Any pushback from buyers?', 'Questions', 'public', null, null, v_now - interval '13 days'),
    ('c0000000-0000-4000-8000-000000000030', v_author_id, 'First prototype for a modular spice rack finished', 'Took three test tolerances to get the sliding dovetail just right (+0.25mm clearance worked best on my machine). Printing the full set tomorrow.', 'Wins', 'public', null, null, v_now - interval '14 days'),
    ('c0000000-0000-4000-8000-000000000031', v_author_id, 'Does matte filament wear down brass nozzles faster?', 'I know glow-in-the-dark and carbon-fiber definitely need hardened steel. What about regular matte PLA or wood-fill if printing several kilos a month?', 'Questions', 'public', null, null, v_now - interval '14 days 12 hours'),
    ('c0000000-0000-4000-8000-000000000032', v_author_id, 'Tracking print time vs quoted time in a simple sheet', 'Discovered small travel moves and color swaps make real prints take 12–15% longer than I mentally estimated. Logging actual hours made quotes way more accurate.', 'Discussion', 'public', null, null, v_now - interval '15 days'),
    ('c0000000-0000-4000-8000-000000000033', v_author_id, 'Ideas for low-waste use of leftover 40–60g spool ends?', 'I have 8 almost-empty rolls sitting around. Hate throwing them away — thinking cable clips, zipper pulls, or mini sample swatches for buyers.', 'Discussion', 'public', null, null, v_now - interval '16 days'),
    ('c0000000-0000-4000-8000-000000000034', v_author_id, 'Cleanest tolerance for snap-fit lids in PLA?', 'Testing hinged small storage boxes. 0.2mm feels too tight after cooling, 0.35mm feels loose. What clearance works consistently on your setup?', 'Questions', 'public', null, null, v_now - interval '17 days'),
    ('c0000000-0000-4000-8000-000000000035', v_author_id, 'Hit 25 completed orders without running any ads', 'Mostly local referrals, WhatsApp status updates, and clean photos of desk setups. Small, consistent daily effort adds up faster than I expected.', 'Wins', 'public', null, null, v_now - interval '18 days'),
    ('c0000000-0000-4000-8000-000000000036', v_author_id, 'What is one mistake you wish you avoided in month one?', 'For me it was buying 10 random colours immediately instead of mastering white, black, beige, and grey first. Half those bright spools are still barely touched.', 'Discussion', 'public', null, null, v_now - interval '19 days')
  on conflict (id) do nothing;

  -- Natural replies across threads
  insert into public.comments (id, user_id, post_id, lesson_id, body, created_at)
  values
    ('d0000000-0000-4000-8000-000000000001', v_author_id, 'c0000000-0000-4000-8000-000000000001', null, 'Auto bed leveling saves so much frustration in week one. Spending time on product testing instead of leveling screws is worth it.', v_now - interval '1 hour 30 minutes'),
    ('d0000000-0000-4000-8000-000000000002', v_author_id, 'c0000000-0000-4000-8000-000000000001', null, 'Agreed — also check spare-parts availability in India before buying any model.', v_now - interval '1 hour'),
    ('d0000000-0000-4000-8000-000000000003', v_author_id, 'c0000000-0000-4000-8000-000000000002', null, 'Clean tolerances on those trays make a huge difference in person. Nice work!', v_now - interval '4 hours'),
    ('d0000000-0000-4000-8000-000000000004', v_author_id, 'c0000000-0000-4000-8000-000000000003', null, 'Indoor decor = matte PLA. Anything near cars, balconies, or laptop vents = PETG every time.', v_now - interval '9 hours'),
    ('d0000000-0000-4000-8000-000000000005', v_author_id, 'c0000000-0000-4000-8000-000000000003', null, 'Same here. PETG stringing is annoying at first, but once retraction is dialed in it prints very reliably.', v_now - interval '7 hours'),
    ('d0000000-0000-4000-8000-000000000006', v_author_id, 'c0000000-0000-4000-8000-000000000004', null, 'For D2C single items I aim for at least 3x landed cost so ad/shipping surprises do not wipe out margin.', v_now - interval '15 hours'),
    ('d0000000-0000-4000-8000-000000000007', v_author_id, 'c0000000-0000-4000-8000-000000000004', null, 'Also include your own time for cleanup and packing — easy to forget early on.', v_now - interval '13 hours'),
    ('d0000000-0000-4000-8000-000000000008', v_author_id, 'c0000000-0000-4000-8000-000000000005', null, 'Yes, white filament absorbs moisture noticeably faster because of the TiO2 pigment. A few hours of drying usually clears it right up.', v_now - interval '22 hours'),
    ('d0000000-0000-4000-8000-000000000009', v_author_id, 'c0000000-0000-4000-8000-000000000006', null, 'Congrats! Local cafes and studios are super underrated first customers.', v_now - interval '1 day 6 hours'),
    ('d0000000-0000-4000-8000-000000000010', v_author_id, 'c0000000-0000-4000-8000-000000000006', null, 'Awesome milestone — once one cafe puts them on tables, nearby ones notice fast.', v_now - interval '1 day 4 hours'),
    ('d0000000-0000-4000-8000-000000000011', v_author_id, 'c0000000-0000-4000-8000-000000000007', null, 'Rigid kraft boxes with honeycomb paper wrap saved me from courier damage and look much more premium than bubble wrap.', v_now - interval '1 day 20 hours'),
    ('d0000000-0000-4000-8000-000000000012', v_author_id, 'c0000000-0000-4000-8000-000000000008', null, 'I only run overnight once the first 3 layers look perfect and I have a smart plug + smoke alarm nearby.', v_now - interval '2 days 4 hours'),
    ('d0000000-0000-4000-8000-000000000013', v_author_id, 'c0000000-0000-4000-8000-000000000009', null, 'Stick to 1–2 reliable suppliers for your core black/white spools so colour shade never shifts between batches.', v_now - interval '2 days 18 hours'),
    ('d0000000-0000-4000-8000-000000000014', v_author_id, 'c0000000-0000-4000-8000-000000000010', null, 'Dish soap + warm water genuinely solves 90% of adhesion headaches.', v_now - interval '3 days 4 hours'),
    ('d0000000-0000-4000-8000-000000000015', v_author_id, 'c0000000-0000-4000-8000-000000000011', null, '0.6mm nozzle for planters is a game changer. Even 2 walls feel noticeably stiffer.', v_now - interval '3 days 18 hours'),
    ('d0000000-0000-4000-8000-000000000016', v_author_id, 'c0000000-0000-4000-8000-000000000012', null, 'Keeping the catalog to 3 clear products makes it way easier for office admins to say yes.', v_now - interval '4 days 5 hours'),
    ('d0000000-0000-4000-8000-000000000017', v_author_id, 'c0000000-0000-4000-8000-000000000013', null, 'Airtight cereal boxes + orange indicating silica gel work surprisingly well for storage!', v_now - interval '4 days 20 hours'),
    ('d0000000-0000-4000-8000-000000000018', v_author_id, 'c0000000-0000-4000-8000-000000000014', null, 'Scarf seam on inner/outer walls makes round parts look way cleaner without adding much print time.', v_now - interval '5 days 6 hours'),
    ('d0000000-0000-4000-8000-000000000019', v_author_id, 'c0000000-0000-4000-8000-000000000015', null, 'I charge a small one-time personalization fee on small quantities and waive it above 20 units.', v_now - interval '5 days 19 hours'),
    ('d0000000-0000-4000-8000-000000000020', v_author_id, 'c0000000-0000-4000-8000-000000000016', null, 'Slight side lighting also shows matte texture way better than overhead room LEDs.', v_now - interval '6 days 8 hours'),
    ('d0000000-0000-4000-8000-000000000021', v_author_id, 'c0000000-0000-4000-8000-000000000017', null, 'Functional replacement parts are great margins — customers care about exact fit over aesthetics.', v_now - interval '6 days 21 hours'),
    ('d0000000-0000-4000-8000-000000000022', v_author_id, 'c0000000-0000-4000-8000-000000000018', null, 'Wall loops add way more strength per gram than cranking infill up past 25%.', v_now - interval '7 days 6 hours'),
    ('d0000000-0000-4000-8000-000000000023', v_author_id, 'c0000000-0000-4000-8000-000000000019', null, 'Yes! Ceiling fans are the #1 cause of sudden warping on large flat bases. Mouse ears + turning off the fan fixes it fast.', v_now - interval '7 days 20 hours'),
    ('d0000000-0000-4000-8000-000000000024', v_author_id, 'c0000000-0000-4000-8000-000000000020', null, 'Always checking bounding box dimensions in mm before quoting is such a good habit.', v_now - interval '8 days 9 hours'),
    ('d0000000-0000-4000-8000-000000000025', v_author_id, 'c0000000-0000-4000-8000-000000000021', null, 'Keep 2 spare nozzles, a silicone sock, spare PTFE tube, and an extra build plate. Cheap insurance.', v_now - interval '8 days 20 hours'),
    ('d0000000-0000-4000-8000-000000000026', v_author_id, 'c0000000-0000-4000-8000-000000000022', null, '0.20mm for almost all practical parts; 0.12–0.16mm only for sloped curves or miniature display items.', v_now - interval '9 days 7 hours'),
    ('d0000000-0000-4000-8000-000000000027', v_author_id, 'c0000000-0000-4000-8000-000000000023', null, 'Top Z distance around 0.22–0.24mm on a 0.2mm layer height + 3 interface layers pops off super cleanly.', v_now - interval '10 days'),
    ('d0000000-0000-4000-8000-000000000028', v_author_id, 'c0000000-0000-4000-8000-000000000024', null, 'Repeat buyers mean you nailed both quality and reliability. Congrats!', v_now - interval '10 days 10 hours'),
    ('d0000000-0000-4000-8000-000000000029', v_author_id, 'c0000000-0000-4000-8000-000000000025', null, 'Identical machines win for business efficiency — one profile, one set of spares, faster turnaround.', v_now - interval '11 days 4 hours'),
    ('d0000000-0000-4000-8000-000000000030', v_author_id, 'c0000000-0000-4000-8000-000000000026', null, 'Huge point. Either design your own, buy commercial rights, or stick to CC0/CC-BY licenses.', v_now - interval '11 days 12 hours'),
    ('d0000000-0000-4000-8000-000000000031', v_author_id, 'c0000000-0000-4000-8000-000000000027', null, 'Medium-viscosity CA gel applied lightly plus activator works cleanly with much less fogging.', v_now - interval '12 days 4 hours'),
    ('d0000000-0000-4000-8000-000000000032', v_author_id, 'c0000000-0000-4000-8000-000000000028', null, 'The paver + foam trick is genuinely one of the best sub-₹200 upgrades you can do.', v_now - interval '12 days 9 hours'),
    ('d0000000-0000-4000-8000-000000000033', v_author_id, 'c0000000-0000-4000-8000-000000000029', null, '50% advance for custom jobs is completely standard. Serious buyers never mind.', v_now - interval '13 days 3 hours'),
    ('d0000000-0000-4000-8000-000000000034', v_author_id, 'c0000000-0000-4000-8000-000000000030', null, 'Always print a small clearance test piece first before running the full 6-hour tray!', v_now - interval '13 days 18 hours'),
    ('d0000000-0000-4000-8000-000000000035', v_author_id, 'c0000000-0000-4000-8000-000000000031', null, 'Wood-fill and glow wear brass fast. Regular matte PLA is mildly abrasive over many kilos, so hardened steel gives peace of mind.', v_now - interval '14 days 6 hours'),
    ('d0000000-0000-4000-8000-000000000036', v_author_id, 'c0000000-0000-4000-8000-000000000032', null, 'Tracking real time instead of trusting memory saves so much margin on tight corporate quotes.', v_now - interval '14 days 20 hours'),
    ('d0000000-0000-4000-8000-000000000037', v_author_id, 'c0000000-0000-4000-8000-000000000033', null, 'Colour swatch cards to hand to B2B clients are the smartest use of spool ends.', v_now - interval '15 days 12 hours'),
    ('d0000000-0000-4000-8000-000000000038', v_author_id, 'c0000000-0000-4000-8000-000000000034', null, '0.25mm works great for sliding parts on calibrated machines; 0.3mm for snap hinges that need a little flex.', v_now - interval '16 days 18 hours'),
    ('d0000000-0000-4000-8000-000000000039', v_author_id, 'c0000000-0000-4000-8000-000000000035', null, 'Huge congrats! Organic orders prove people actually want the product.', v_now - interval '17 days 14 hours'),
    ('d0000000-0000-4000-8000-000000000040', v_author_id, 'c0000000-0000-4000-8000-000000000036', null, 'Same! Black, white, warm beige, and grey easily cover 80% of real orders.', v_now - interval '18 days 12 hours'),
    ('d0000000-0000-4000-8000-000000000041', v_author_id, 'c0000000-0000-4000-8000-000000000002', null, 'Did you print at 0.2mm or 0.16mm layer height? Walls look really smooth.', v_now - interval '3 hours'),
    ('d0000000-0000-4000-8000-000000000042', v_author_id, 'c0000000-0000-4000-8000-000000000009', null, 'Good reminder to keep batch numbers written down when reordering.', v_now - interval '2 days 12 hours'),
    ('d0000000-0000-4000-8000-000000000043', v_author_id, 'c0000000-0000-4000-8000-000000000011', null, 'Worth calibrating flow rate separately when swapping to 0.6mm — saves stringing.', v_now - interval '3 days 14 hours'),
    ('d0000000-0000-4000-8000-000000000044', v_author_id, 'c0000000-0000-4000-8000-000000000019', null, 'Adding a 5-layer skirt draft shield also helps if you cannot stop airflow completely.', v_now - interval '7 days 16 hours'),
    ('d0000000-0000-4000-8000-000000000045', v_author_id, 'c0000000-0000-4000-8000-000000000029', null, 'Sharing a quick slicer preview screenshot before collecting advance builds trust too.', v_now - interval '12 days 20 hours')
  on conflict (id) do nothing;
end;
$$;
