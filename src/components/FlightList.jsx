import { useMemo, useState } from "react";
import { altitudeText, speedText, prettyCallsign } from "../lib/format.js";
import "./FlightList.css";

// Sort keys and how to derive a comparable value for each row.
const SORTERS = {
  callsign: (a) => prettyCallsign(a.callsign).toLowerCase(),
  altitude: (a) => (a.onGround ? -1 : a.baroAltitude ?? -Infinity),
  speed: (a) => a.velocity ?? -Infinity,
};

const COLUMNS = [
  { key: "callsign", label: "Callsign", sortable: true },
  { key: "registration", label: "Registration", sortable: false },
  { key: "altitude", label: "Altitude", sortable: true },
  { key: "speed", label: "Speed", sortable: true },
  { key: "country", label: "Country", sortable: false },
];

function compare(a, b, key, dir) {
  const va = SORTERS[key](a);
  const vb = SORTERS[key](b);
  let cmp;
  if (typeof va === "string" || typeof vb === "string") {
    cmp = String(va).localeCompare(String(vb));
  } else {
    cmp = va < vb ? -1 : va > vb ? 1 : 0;
  }
  return dir === "asc" ? cmp : -cmp;
}

export default function FlightList({ aircraft = [], selectedId, onSelect }) {
  const [sortKey, setSortKey] = useState("callsign");
  const [sortDir, setSortDir] = useState("asc");

  const rows = useMemo(() => {
    const copy = [...aircraft];
    copy.sort((a, b) => compare(a, b, sortKey, sortDir));
    return copy;
  }, [aircraft, sortKey, sortDir]);

  function toggleSort(key) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const count = aircraft.length;
  const heading = `${count} aircraft`;

  return (
    <section className="flight-list" aria-label="Aircraft in view">
      <p className="flight-list-count" aria-live="polite">
        {heading}
      </p>

      {count === 0 ? (
        <p className="flight-list-empty">
          No aircraft in view — try zooming out.
        </p>
      ) : (
        <table className="flight-list-table">
          <caption className="sr-only">
            List of aircraft currently in view. Use the column headers to sort.
          </caption>
          <thead>
            <tr>
              {COLUMNS.map((col) => {
                const active = col.sortable && col.key === sortKey;
                const ariaSort = col.sortable
                  ? active
                    ? sortDir === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                  : undefined;
                return (
                  <th key={col.key} scope="col" aria-sort={ariaSort}>
                    {col.sortable ? (
                      <button
                        type="button"
                        className="flight-list-sort"
                        onClick={() => toggleSort(col.key)}
                      >
                        <span>{col.label}</span>
                        <span aria-hidden="true" className="flight-list-arrow">
                          {active ? (sortDir === "asc" ? "▲" : "▼") : "↕"}
                        </span>
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const selected = a.icao24 === selectedId;
              return (
                <tr
                  key={a.icao24}
                  className={selected ? "flight-row selected" : "flight-row"}
                  aria-selected={selected}
                >
                  <th scope="row">
                    <button
                      type="button"
                      className="flight-list-select"
                      onClick={() => onSelect?.(a.icao24)}
                    >
                      {prettyCallsign(a.callsign)}
                    </button>
                  </th>
                  <td>{a.registration || "—"}</td>
                  <td>{altitudeText(a.baroAltitude, a.onGround)}</td>
                  <td>{speedText(a.velocity)}</td>
                  <td>{a.originCountry || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
