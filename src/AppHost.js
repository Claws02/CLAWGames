// ============================================================
// APP HOST — CLAWGames' side of the claw-core contract.
//
// claw-core's files import exactly these names from src/AppHost.js. In
// HundredBlockDash they are the board game's real modules; here they are the
// arcade's, and most are deliberately small: the arcade has no board, no
// economy and no tabletop mirror mode.
// ============================================================

import { state, playerCount, setPlayerCount } from './host/ArcadeState.js';
import { skillFor } from './host/BotTiers.js';
import * as Toast from './arcade/Toast.js';
export { DISTRICT_BIOMES, HBD_BIOMES } from './host/biomes.js';
export { state, playerCount, setPlayerCount };

// The bot opponents. The core asks one question of them: how good are they.
export const Bot = { skill: () => skillFor(state.botDifficulty) };

// Tabletop mirror mode (both ends of a phone lying flat) is a HundredBlockDash
// feature the arcade does not offer yet, so every card is shown once, upright.
export const DualRead = {
    isMirrorMode: () => false,
    pressedSide: () => 0,
    present: () => false,
    refresh() {}, clearAll() {}, unmirror() {},
};

// The arcade has no coins on screen; results toast instead.
export const loadUIManager = () => Promise.resolve({
    animateCoinDisplay() {}, updateUI() {},
    toast: (msg, color) => Toast.show(msg, color),
});

// Stage scenery borrowed from the board's renderer. Not available outside
// HundredBlockDash yet: every prop is an empty group, so stages render their
// floor, lights and players without the roadside dressing.
export const PROP_KIT = new Proxy({}, { get: () => () => new THREE.Group() });

// There is no board render loop to pause while a 3D stage owns the GPU.
export function setBoardPaused() {}

// Payouts are only read on the board path; the arcade keeps its own tally.
export const MINIGAME_REWARD = 0;
export const MINIGAME_PLACE_COINS = { 2: [0, 0], 3: [0, 0, 0], 4: [0, 0, 0, 0] };

// Play Together. Rooms signal in their own namespace so an arcade room can
// never collide with a HundredBlockDash match. turnServers empty = public STUN
// only, which roughly one network in ten cannot get through (see DESIGN §4):
// a phone on mobile data, or a guest WiFi that keeps devices apart.
//
// TURN_SERVERS: fixed TURN servers, for a provider without a Worker. Not used
// now: TURN_CREDENTIALS_URL below (the Cloudflare relay) replaces it, because a
// server listed here is public to anyone who opens the page. docs/TURN.md.
//   turnServers: [
//       { urls: 'turn:global.relay.example.com:80', username: 'USER', credential: 'PASS' },
//       { urls: 'turns:global.relay.example.com:443?transport=tcp', username: 'USER', credential: 'PASS' },
//   ],
export const NET_APP_ID = 'claw-games';
export const TURN_SERVERS = [];   // ← paste here (see above)
// Matchmaking (signaling) relays. Phones find each other through public Nostr
// relays; once linked, game data goes phone to phone and never touches them.
// Without this list Trystero picks 5 small hobby relays from the app name. This
// list keeps those 5 (so a phone still on a cached older build can meet a new
// one) and adds larger, busier relays from Trystero's own list, so a room still
// forms when a few are down. Two phones meet if they share one relay.
// qa/relays.mjs checks each one answers; the online CI job runs it daily.
export const NOSTR_RELAYS = [
    // From Trystero's built-in list. Checked Dec 23 by qa/netscale.js (12 phones, one
    // address): damus and nos.lol rate-limit a busy room but still help; dropped
    // relay.nostr.place (asks for proof-of-work, so it never carries a room) and
    // hol.is, koru.bitcointxoko.org, hornetstorage.net (not answering since Dec 19).
    'wss://relay.damus.io',
    'wss://nos.lol',
    'wss://purplerelay.com',
    'wss://nostr.data.haus',
    'wss://relay.binaryrobot.com',
    'wss://nostr-01.yakihonne.com',
    'wss://nostr.sathoarder.com',
    // 2 of the 5 Trystero picked for 'claw-games' before this list existed, so a
    // phone on a cached older build still meets a new one
    'wss://relay.mostro.network',
    'wss://x.kojira.io',
];
// The Cloudflare relay (TURN). This is the address of CLAW's own Worker
// (cloudflare/turn-worker/), not a key: the key stays in Cloudflare. The Worker
// hands each phone credentials for a few hours and stops at the monthly cap.
// Empty = no relay (direct links only). Steps: cloudflare/turn-worker/README.md.
export const TURN_CREDENTIALS_URL = 'https://claw-turn.calebtlawson.workers.dev/ice?game=claw-games';   // Caleb's Cloudflare Worker (cloudflare/turn-worker), live Dec 23
export const RELEASE = { version: '0.1.0', turnServers: TURN_SERVERS, nostrRelays: NOSTR_RELAYS, turnCredentialsUrl: TURN_CREDENTIALS_URL };
