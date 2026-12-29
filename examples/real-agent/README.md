# Real agent example

It proposes one edit to `sandbox/session.json`, pauses, and waits for a person on `/live`.

- **Approve:** it makes exactly the edit you saw.
- **Reject, no answer, or no connection:** it stops and leaves the file alone.

## Run it

Set up Supabase and `.env.local` first, as described in the [main README](../../README.md#approve-a-real-agent).

```bash
npm run key -- --name "my laptop"                          # shows the key once
cp examples/real-agent/.env.example examples/real-agent/.env   # paste the key here
npm run dev                                                # in one terminal
npm run agent                                              # in another
```

Then open http://localhost:3000/live and decide. Run the agent again to propose the opposite edit.

## What it doesn't do

`checkpoint()` stops an agent that calls it. It can't hold back one that skips the call. For that, the agent must not have permission to make the change by itself.
