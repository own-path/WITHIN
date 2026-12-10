# WITHIN · The Second Track

A short 3D browser walk beneath Toronto’s CN Tower. Move with WASD, the arrow keys, or the touch controls. Follow the rails and listen for the bell. Sound and story memory are opt-in.

Run `npm ci`, `npm run build`, and `python3 -m http.server 8437 --directory dist`. The frontend is a static WebGL game. The carved tower and traveler were built from original orthographic pixel art with Daniel White’s sprite-stacking skill. The source views can be regenerated with `python3 art/generate_slices.py /path/to/sprite-stacking /tmp/within-inspection`.

Deploy the Supabase migration and enable anonymous sign-in on the linked Supabase project. The static client uses its public browser key from `dist/config.js`. Deploy `within-story` as an Edge Function and configure `WITHIN_ANTHROPIC_API_KEY` as a server-side secret to enable the Deep Agent. The story defaults to a scripted line when the function or model is unavailable. The client saves one opt-in walk per anonymous user. Erasing the walk also deletes its agent checkpoint.
