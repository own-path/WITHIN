# WITHIN · The Second Track

A short 3D browser walk beneath Toronto’s CN Tower. Move with WASD, the arrow keys, or the touch controls. Follow the rails and listen for the bell. Sound and story memory are opt-in.

Run `npm ci`, `npm run build`, and `python3 -m http.server 8437 --directory dist`. The frontend is a static WebGL game. The carved tower and traveler were built from original orthographic pixel art with Daniel White’s sprite-stacking skill. The source views can be regenerated with `python3 art/generate_slices.py /path/to/sprite-stacking /tmp/within-inspection`.

Deploy the Supabase migration and enable anonymous sign-in on the linked Supabase project. The static client uses its public browser key from `dist/config.js`. Deploy `within-story` as an Edge Function and configure `WITHIN_ANTHROPIC_API_KEY` as a server-side secret to enable the Deep Agent. The story defaults to a scripted line when the function or model is unavailable. The client saves one opt-in walk per anonymous user. Erasing the walk also deletes its agent checkpoint.

## City maps

The destination screen opens the original walk or a free-roam city. Walk with WASD, arrow keys or the touch controls. In Toronto, use E or **Board transit** near a stop, then request the next stop to get off. Press M to open the map.

- Toronto map, neighbourhoods and TTC route geometry are adapted from City of Toronto Open Data under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-license/). The game uses a selection of TTC routes and stops with gameplay timing.
- Paris street and arrondissement data © Ville de Paris, [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The adapted Paris database is available in `dist/assets/paris` under the same license. Source datasets are [Filaire de voies](https://opendata.paris.fr/explore/dataset/voie/) and [Arrondissements](https://opendata.paris.fr/explore/dataset/arrondissements/).
- City blocks use generated voxel architecture and selected modeled landmarks. The street layouts come from the published data. Landmark sources are linked in `dist/assets/voice/landmarks.json`.

## Landmark guide

The guide triggers when your traveler approaches an authored landmark. Optional story memory stores the landmark ID and approved fact index for that anonymous walk. It stores no movement coordinates. The Deep Agent may select only a fact from the curated catalog. A fixed fact is used when the agent is unavailable. Voice clips are baked with OpenBMB VoxCPM1.5 using its 4-bit MLX conversion. The browser can speak the caption if its matching clip cannot play.
