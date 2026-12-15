import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { request } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

function Track({ track, serverTime, volume, path, gm, send }) {
  const audio = useRef(null);
  useEffect(() => {
    const sound = audio.current;
    if (!track.playing || !volume) {
      sound.pause();
      return;
    }
    const offset = Math.max(0, serverTime - track.start + track.offset);
    if (!track.loop && offset >= track.duration) {
      sound.pause();
      return;
    }
    sound.currentTime = offset % track.duration;
    sound.play().catch((e) => {
      if (e.name !== "AbortError")
        toast.error("Permita a reprodução de áudio no navegador.");
    });
    return () => sound.pause();
  }, [track.playing, track.start, track.loop, serverTime, !!volume]);
  useEffect(() => {
    const sound = audio.current;
    const timer = setInterval(() => {
      if (Math.abs(sound.volume - volume) < 0.06) {
        sound.volume = volume;
        clearInterval(timer);
      } else sound.volume += (volume - sound.volume) * 0.3;
    }, 55);
    return () => clearInterval(timer);
  }, [volume]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <audio
        ref={audio}
        src={"/api/" + path + track.id + "/"}
        loop={track.loop}
        preload="none"
      />
      <span>
        {track.playing ? "▶ " : ""}
        {track.playlist} · {track.name}
      </span>
      {gm &&
        [
          [
            track.playing ? "pause" : "play",
            track.playing ? "Pausar" : "Tocar",
          ],
          ["loop", track.loop ? "Repetir ✓" : "Repetir"],
          ["stop", "Parar"],
        ].map(([action, label]) => (
          <Button
            variant="outline"
            size="sm"
            key={action}
            onClick={() => send({ action, id: track.id })}
          >
            {label}
          </Button>
        ))}
    </div>
  );
}

export function AudioPanel({ table, gm }) {
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(0.4);
  const path = "vtt/" + table.id + "/audio/";
  const { data, refetch } = useQuery({
    queryKey: ["audio", table.id],
    queryFn: () => request(path),
  });
  async function send(body) {
    try {
      await request(path, "POST", body);
      await refetch();
    } catch (error) {
      toast.error(error.message);
    }
  }
  return (
    <details className="mb-3 rounded-lg border p-3 text-xs">
      <summary className="cursor-pointer">
        Ambientação sonora · {data?.tracks.filter((t) => t.playing).length || 0}{" "}
        em reprodução
      </summary>
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setEnabled(!enabled)}
          >
            {enabled ? "Silenciar" : "Ativar som"}
          </Button>
          <input
            aria-label="Volume local"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
        </div>
        {gm && (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(new FormData(e.currentTarget));
            }}
          >
            <input
              name="playlist"
              placeholder="Playlist"
              required
              maxLength={48}
              className="arcane-field max-w-40"
            />
            <input type="file" accept=".wav" name="file" required />
            <Button size="sm">Enviar WAV</Button>
            <p>Som próprio ou licenciado · PCM 16 bits · até 16 MB</p>
          </form>
        )}
        {data?.tracks.map((t) => (
          <Track
            key={t.id}
            track={t}
            path={path}
            gm={gm}
            send={send}
            volume={enabled ? volume : 0}
            serverTime={data.serverTime}
          />
        ))}
      </div>
    </details>
  );
}
