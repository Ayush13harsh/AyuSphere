"use client";
import { useState } from "react";
import { Icon } from "./CareIcon";

export default function HeartPlate() {
  const [paused, setPaused] = useState(false);
  return (
    <figure className={"heart-plate" + (paused ? " plate-paused" : "")}>
      <div className="plate-drafting" aria-hidden="true">
        <i />
        <b />
      </div>
      <img
        src="/heart-atlas.webp"
        width="930"
        height="930"
        fetchPriority="high"
        alt="Sculptural anatomical heart in translucent green glass"
      />
      <figcaption>
        Anatomical study <span>/</span> Heart
      </figcaption>
      <button
        type="button"
        className="motion-switch"
        aria-label={paused ? "Play artwork motion" : "Pause artwork motion"}
        onClick={() => setPaused((value) => !value)}
      >
        <Icon name={paused ? "play" : "pause"} size={14} />
      </button>
    </figure>
  );
}
