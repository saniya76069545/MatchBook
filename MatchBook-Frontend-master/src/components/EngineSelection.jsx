import React, { useState } from "react";
import "./EngineSelection.css";

function EngineSelection() {
  const [selectedEngine, setSelectedEngine] = useState("Naive");

  return (
    <section className="engine-selection">
      <h2>Engine Selection</h2>

      <label htmlFor="engine">Choose Matching Engine:</label>

      <select
        id="engine"
        value={selectedEngine}
        onChange={(e) => setSelectedEngine(e.target.value)}
      >
        <option value="Naive">Naive Engine</option>
        <option value="Optimized">Optimized Engine</option>
      </select>

      <p>Selected Engine: <strong>{selectedEngine}</strong></p>
    </section>
  );
}

export default EngineSelection;