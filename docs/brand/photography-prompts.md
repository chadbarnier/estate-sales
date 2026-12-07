# Photography: art direction and prompt pack

Draft for brand direction v3. Shot IDs (E1, L1, H1, T1…) match the placeholder slots in `docs/brand/homepage-mock.html`. Generate each one, save it as `docs/brand/photos/<ID>.jpg`, and the mock can be republished with real images.

## Two kinds of photo

| | Editorial (ours) | Phone (theirs) |
| --- | --- | --- |
| Used for | Marketing site hero, seller pages, social ads, press | Listing examples, haul wall, category tiles, social posts that look like real users |
| Feel | Thoughtful, warm, bright, uncluttered. Morning sun. Like a good interiors magazine, but lived-in, not styled to death | Honest, quick, a bit wrong: tilted horizon, flash glare, mixed light, thumb-adjacent framing, clutter at the edge |
| Camera words | 35mm or 50mm lens, natural window light, soft shadows, shallow depth of field, Kodak Portra 400 colour, fine film grain | "Shot on iPhone", phone camera, on-camera flash or harsh overhead light, slightly overexposed window, motion blur, uneven white balance, casual snapshot |
| People | Hands and backs only. No faces | Hands, arms, the odd back of a head. No faces |
| Never | Luxury staging, perfect symmetry, stock-photo smiles | Anything that looks like an ad |

## Rules for every shot (privacy and safety)

- No readable faces, family photos, mail, documents, house numbers or street signs. This matches the spec's photo rules for sellers.
- No brand logos except on genuinely vintage objects (record labels are fine if illegible).
- Australian, specifically Sydney: Federation brick, 1960s brick veneer, fibro cottages, terracotta roofs, jacaranda trees, Hills hoists, utes, a Corolla or a Hilux.
- Things look loved and used, not antique-shop pristine. Price tags are white swing tags on string, handwritten in pen.
- Avoid anything that implies the owner has died (urns, sympathy cards, hospital items).

## Reusable style blocks

Paste one of these after the scene description.

**EDITORIAL:** `editorial interiors photograph, 35mm lens, soft natural morning light through windows, warm Kodak Portra 400 colour, fine film grain, shallow depth of field, lived-in and uncluttered, honest, no people's faces, photorealistic`

**PHONE:** `casual smartphone snapshot, shot on an iPhone, slightly tilted horizon, imperfect framing, harsh on-camera flash or mixed indoor light, a little motion blur, slightly overexposed highlights, ordinary and unposed, photorealistic, no faces`

For Midjourney add `--style raw --v 7` and the aspect ratio below. For other tools, put the aspect ratio in the settings.

## Shot list

### Editorial

| ID | Ratio | Scene |
| --- | --- | --- |
| E1 | 4:5 | A sunlit lounge room in a 1960s Sydney brick house on the morning of an estate sale. Teak sideboard, a mustard armchair, a brass floor lamp and stacks of records, each with a small white handwritten swing tag on string. Doorway to a hallway, sun on the floorboards, plants outside the window. + EDITORIAL |
| E2 | 3:2 | Still life on a teak sideboard: a 1970s turntable, a crate of vinyl records, a ceramic lamp and a small handwritten price tag. Late morning side light, warm wall. + EDITORIAL |
| E3 | 16:9 | The front of a Federation brick cottage in an inner-west Sydney street, a jacaranda tree in full purple bloom, petals on the footpath, a simple hand-painted "Estate sale today" sign leaning on the fence, early morning light. No house number visible. + EDITORIAL |
| E4 | 5:4 | Close-up of two hands wrapping a floral china teacup in newspaper on a kitchen table, more china stacked nearby, soft window light, calm and tender. No faces. + EDITORIAL |

### Phone: listing photos (what a seller actually uploads)

| ID | Ratio | Scene |
| --- | --- | --- |
| L1 | 4:3 | A lounge room photographed from the doorway: old floral couch, side tables, a TV cabinet, a bright window blowing out the highlights. + PHONE |
| L2 | 4:3 | A dining room with a glass china cabinet full of plates and crystal, an extendable table covered in items, overhead light. + PHONE |
| L3 | 4:3 | A suburban garage crowded with hand tools, a workbench, jars of screws, a pushbike, fluorescent light. + PHONE |
| L4 | 4:3 | A sunroom with cane furniture, pot plants and louvre windows, slightly crooked shot. + PHONE |

### Phone: haul photos (what a buyer posts)

| ID | Ratio | Scene |
| --- | --- | --- |
| H1 | 3:4 | A hand holding up a vintage vinyl record in front of a car's passenger seat, flash on, glare on the plastic sleeve. + PHONE |
| H2 | 4:5 | A ceramic table lamp with a pleated shade lying in a hatchback boot on a picnic blanket, afternoon shade. + PHONE |
| H3 | 3:4 | A mid-century armchair strapped onto the tray of a ute on a suburban street, blue sky, shot from the footpath. + PHONE |
| H4 | 1:1 | A cardboard box of coloured Pyrex bowls on timber floorboards, top-down, a foot and a sneaker at the edge. + PHONE |
| H5 | 4:3 | An old metal toolbox open on a workbench, chisels and a hand plane inside, a hand reaching in. + PHONE |
| H6 | 4:5 | A short queue of people (backs only) outside a brick house's front gate at 7am, long low sun, a coffee cup in the foreground. + PHONE |

### Phone: category tiles

| ID | Ratio | Scene |
| --- | --- | --- |
| T1 | 16:10 | Fingers flicking through a crate of vinyl records on a garage floor. + PHONE |
| T2 | 16:10 | A teak sideboard in a half-emptied room with a handwritten swing tag on one handle. + PHONE |
| T3 | 16:10 | Hand tools hung on a pegboard in a shed, a white price tag on a saw. + PHONE |
| T4 | 16:10 | Pyrex and Corningware dishes lined up on a laminex kitchen bench. + PHONE |
| T5 | 16:10 | Early-morning queue at a front gate, backs only, someone holding a reusable shopping bag. + PHONE |

## After generating

1. Discard anything with a readable face, text, house number or a mangled hand.
2. Keep phone shots imperfect; don't fix their colour.
3. Editorial shots can take a light, consistent grade: warm whites and slightly lifted shadows.
4. Before launch, replace generated listing and haul photos with real ones from founding sellers and members, with their permission. Generated images stay in marketing only.
