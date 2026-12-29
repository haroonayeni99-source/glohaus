"use client";
import { useState } from "react";
import { Submit, type Overview } from "./trainer-forms";
export function AcademyCustomisation({
  trainer,
}: {
  trainer: Overview["trainers"][number];
}) {
  const [portfolio, setPortfolio] = useState(trainer.portfolio ?? []);
  return (
    <details>
      <summary>Customise your Academy profile</summary>
      <Submit
        label="Save Academy profile"
        build={(v) => ({
          action: "customise",
          name: v.name,
          description: v.description,
          biography: v.biography,
          profile_image_url: v.profile_image_url || null,
          cover_image_url: v.cover_image_url || null,
          portfolio,
        })}
      >
        <label>
          Training business name
          <input
            name="name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={trainer.name}
          />
        </label>
        <label>
          Training business description
          <textarea
            name="description"
            maxLength={2000}
            defaultValue={trainer.description}
          />
        </label>
        <label>
          Educator biography
          <textarea
            name="biography"
            maxLength={2000}
            defaultValue={trainer.biography}
          />
        </label>
        <label>
          Profile image URL
          <input
            name="profile_image_url"
            type="url"
            maxLength={1000}
            defaultValue={trainer.profile_image_url ?? ""}
            placeholder="https://"
          />
        </label>
        <label>
          Cover image URL
          <input
            name="cover_image_url"
            type="url"
            maxLength={1000}
            defaultValue={trainer.cover_image_url ?? ""}
            placeholder="https://"
          />
        </label>
        <p>
          These HTTPS links are private draft references. Use reviewed profile
          images below to publish images or uploaded portfolio videos. Keep
          learner and identity documents private.
        </p>
        {portfolio.map((item, i) => (
          <fieldset key={i}>
            <legend>Portfolio item {i + 1}</legend>
            <label>
              Media type
              <select
                value={item.type}
                onChange={(e) =>
                  setPortfolio(
                    portfolio.map((entry, index) =>
                      index === i
                        ? {
                            ...entry,
                            type: e.target.value as "image" | "video",
                          }
                        : entry,
                    ),
                  )
                }
              >
                <option value="image">Image</option>
                <option value="video">Video demonstration</option>
              </select>
            </label>
            <label>
              Media URL
              <input
                type="url"
                required
                value={item.url}
                onChange={(e) =>
                  setPortfolio(
                    portfolio.map((entry, index) =>
                      index === i ? { ...entry, url: e.target.value } : entry,
                    ),
                  )
                }
              />
            </label>
            <label>
              Caption
              <input
                maxLength={300}
                value={item.caption}
                onChange={(e) =>
                  setPortfolio(
                    portfolio.map((entry, index) =>
                      index === i
                        ? { ...entry, caption: e.target.value }
                        : entry,
                    ),
                  )
                }
              />
            </label>
            <button
              type="button"
              onClick={() =>
                setPortfolio(portfolio.filter((_, index) => index !== i))
              }
            >
              Remove item {i + 1}
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          disabled={portfolio.length >= 20}
          onClick={() =>
            setPortfolio([
              ...portfolio,
              { type: "image", url: "", caption: "" },
            ])
          }
        >
          Add portfolio image or video
        </button>
      </Submit>
    </details>
  );
}
