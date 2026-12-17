import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import { App } from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("eutopia-webui: no #root element in the document");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
