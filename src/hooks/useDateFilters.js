"use client";
import { useState, useMemo } from "react";
import { presetRange } from "@/utils/dates";
export function useDateFilters(initial = "all") {
  const [state, setState] = useState({ preset: initial, from: null, to: null });
  const range = useMemo(() => (state.preset === "custom" ? { from: state.from, to: state.to } : presetRange(state.preset)), [state]);
  return { state, setState, range, preset: state.preset };
}
