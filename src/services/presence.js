// Presença multiplayer — INTERFACE preparada, sem implementação (MVP é single-player).
//
// Plano: usar Supabase Realtime (canal "presence" por sala) para publicar o estado do jogador
// (x, y, dir, pose, room, activity) a ~5 Hz e receber o dos outros. A engine já oferece:
//   engine.upsertRemote({ id, name, avatar, x, y, dir, pose })   engine.removeRemote(id)
//   engine.on('state', (snapshot) => channel.publish(snapshot))   // throttled
//
// Mensagens de "atividade" (ex.: "João está estudando na biblioteca") saem de
//   room + activity ('studying' | 'simulado' | 'walking'), derivados de engine.snapshot().

export class NullPresence {
  join() {}
  leave() {}
  publish() {}
  onPeers() { return () => {}; }
}

// Esboço do contrato que a implementação real deve seguir:
// class SupabasePresence {
//   constructor(supabase, userId) {}
//   join(roomId, profile)            // canal `world:${roomId}`
//   publish(snapshot)                // channel.track(snapshot)
//   onPeers(cb)                      // cb(peers[]) em sync/join/leave
//   leave()
// }

export function describeActivity(peer) {
  const where = peer.roomName ? ` na ${peer.roomName.toLowerCase()}` : '';
  if (peer.activity === 'simulado') return `${peer.name} está fazendo um simulado.`;
  if (peer.activity === 'studying') return `${peer.name} está estudando${where}.`;
  return `${peer.name} está caminhando${where}.`;
}
