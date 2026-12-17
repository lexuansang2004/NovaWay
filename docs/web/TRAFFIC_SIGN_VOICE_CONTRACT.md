# SAF-VOICE01 — Voice Traffic Sign Alert

17/11/2026. User explicitly supplied feature and five UI acceptance cases; scope approved in that request. Branch `feat/traffic-sign-voice-alerts`, commit `feat: add traffic sign voice alerts`. This contract precedes implementation. No DB/HTTP/WS changes, paid TTS, HERE calls, camera/GPS or user account needed.

## Source and scope

Sign meaning checked against [official QCVN41:2024 annex](https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/11/51-bgtvt-kem.pdf), issued with [51/2024/TT-BGTVT](https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/11/51-bgtvt.pdf). PDF403pages downloaded locally for read-only review; pp87–94 prohibition,98–109 danger,115–116 directions,123 lane, urban sign appendix. Rendered98/106/116 checked. W.201a left/b right; W.201c/d rollover differ from a/b; W.219 downhill/W.220 uphill; W.222a slippery/W.222b dangerous shoulder; R.301b right/c left. No wildcard variant inference. W.225 is children, not proof that every occurrence is a school; user-specified school phrase retained as requested UX, not new legal definition. Filtering/priority/cooldown are NovaWay policies, not mandated by QCVN; no certification claim.

Module processes already eligible/context-checked sign codes. This is not camera recognition, route matching, sign geolocation, current legal-limit calculation or a source approval. Real source integration remains a separate gate.

## Input/output and precedence

`{signs:string[],speed:number,turn_signal:'left'|'right'|'none',mode?:'standard'|'beginner'}`. Default standard. Unknown/invalid mode, nonfinite/negative/>300speed, >64signs or code>64chars → INVALID_INPUT and no TTS. Codes normalized case/spacing narrowly; dynamic P.127(X) only positive integer1–200. Unknown/ambiguous variants silent, never read raw code or untrusted text.

- Level1: P.127, R.420, P.125, P.102, W.201/W.202 recognized variants, W.219/220/210/211/222/225. P.123a with left signal or b with right becomes urgent at any valid speed.
- Level2: P.123a/b, known P.124 variants, P.130/P.131 variants, R.411; eligible if speed<40 or signal!=none. No invented lane directions from R.411 alone.
- I.407 and W.205 variants silent in both modes; R.301 only beginner. This preserves TC2 when W.205a remains selected.
- Specific low-speed override at speed<15 takes precedence: only P.102 and matching P.123 turn alerts remain. This follows the user's explicit parenthetical; despite the preceding phrase saying skip levels2/3, other level1 signs are also suppressed under this special rule. At15 normal rules resume; at40 level2 needs a signal.
- Rank urgent/level1 before level2/beginner, then prohibited P > danger W > mandatory R, stable tie by input order. Maximum2 sign messages, no caching the unselected third sign. Two distinct codes with identical text need not be repeated in the same sentence batch.
- Common additional codes are an explicit versioned dictionary, not all QCVN codes. Unknown code logs why and stays silent. Table of supported mappings is exported for review; preserve variant-specific meaning.

## Text and cooldown

Exact user phrases take precedence over8–15word target (P.125 and R.301b/c are shorter). Other templates target8–15whitespace tokens per sentence. P.127 numbers spoken Vietnamese, including mốt/lăm and hundreds; exact “ki-lô-mét trên giờ.”. Never synthesize P./W./R./I. codes or raw digits from selected signs.

Cooldown45seconds per canonical full code, including P.127 value so a new limit is not suppressed by a different value. Applies to urgent repeats too; no hidden urgency bypass. Commit only on actual speech start, not on filter selection/submission/failure. Pending reservations suppress duplicate submissions before onstart; on discard/error they release. RAM-only bounded cache per controller, clock rollback handled conservatively; reset only via explicit new simulator run. No cooldown/history in DB/localStorage.

## Shared audio

Use existing SpeechPort/JourneyVoiceArbiter, extend optional callbacks for started/complete/error/discard. Priority terrain > sign-urgent > sign > navigation > test; urgent sign preempts normal sign/directions, terrain remains ahead. No simultaneous speech; only latest valid queued direction resumes. Callback events/cleanup must be once and cancel-safe, no stale job after close/hidden. Local Vietnamese voice only; unavailable/error/timeout is reported and cannot earn an audible PASS. Voice mute supported, silent/cooldown/invalid never call TTS.

## Simulator and acceptance

Separate QA HTML entry, not added to account production navigation. It exposes code selection/input, speed slider, signal buttons, standard/beginner, enable audio, Trigger, reset campaign, local voice name/status, bounded text/event log and TTS call/start/end counts. Local-only/no external connect. Trigger uses actual module and shared speech adapter, no test-case shortcut to a PASS. Five-case campaign recognises actual inputs and counts only correct outcomes, with onstart+onend for spoken cases; no reset or fake clock between native TC1–5. TC5 must be triggered within45seconds of TC4 start; UI shows remaining cooldown. Capture visible result each native case. Automated speech stub is separately labelled fixture evidence; native uses Chrome's actual local speech callbacks, not injected callbacks.

Required native order: standard35none R301b/W205a SILENT0calls; beginner same input exact right phrase; standard25left P123a exact urgent phrase; standard70none P127(50)/W201a/I407 exact two phrases; immediate P127(50) COOLDOWN_SKIPPED with unchanged call count. Root lint/test/build; unit all branches/boundaries/duplicates/order/text/expiry/audio errors/arbiter preemption; browser fixture5continuous, controls/a11y/mute/errors/no-external. If any native case fails, fix and restart the full five-case campaign. Audio callbacks confirm browser dispatch, not an acoustic microphone measurement; do not claim subjective speaker intelligibility from logs alone.
