"use client";
import { useId, useState } from "react";
import { ArrowRight, CalendarDays, Images, Store } from "lucide-react";
import { integrationGuides, type IntegrationGuideKey } from "@/content/integration-guides";
import "./integration-guide.css";

export function IntegrationGuide({ provider, available = false }: { provider: IntegrationGuideKey; available?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const guide = integrationGuides[provider];
  return <div className="integration-guide">
    <button type="button" className="button button-secondary" aria-label={`How to connect ${guide.name}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>How to connect</button>
    <div id={id} role="region" aria-label={`${guide.name} connection guide`} hidden={!open}>
      <h4>{guide.name}: how to connect</h4>
      {!available && <p><strong>Not available for this profile yet.</strong> These steps are for when the connection is enabled.</p>}
      <h5>What it does</h5><p>{guide.benefit}</p>
      {guide.flow && <figure className="integration-guide-flow">
        <div aria-hidden="true">
          <span>{provider === "apple" ? <Store /> : provider === "instagram" || provider === "tiktok" ? <Images /> : <CalendarDays />}{guide.flow[0]}</span>
          <ArrowRight />
          <span>{provider === "apple" ? <CalendarDays /> : <Store />}{guide.flow[1]}</span>
        </div>
        <figcaption>{available ? "Updates travel" : "When enabled, updates travel"} from {guide.flow[0]} to {guide.flow[1]}.</figcaption>
      </figure>}
      <h5>What you need and share</h5><ul>{guide.needs.map(text => <li key={text}>{text}</li>)}</ul>
      <h5>Connect, step by step</h5><ol>{guide.steps.map(text => <li key={text}>{text}</li>)}</ol>
      <h5>Check it worked</h5><p>{guide.check}</p>
      <h5>Disconnect</h5><ol>{guide.disconnect.map(text => <li key={text}>{text}</li>)}</ol>
      <h5>Need help?</h5><ul>{guide.problems.map(text => <li key={text}>{text}</li>)}</ul>
      <h5>Which way do updates travel?</h5><p>{guide.updates}</p>
    </div>
  </div>;
}
