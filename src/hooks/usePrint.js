"use client";
import { useRef } from "react";
import { useReactToPrint } from "react-to-print";
export function usePrint() { const ref = useRef(null); const print = useReactToPrint({ contentRef: ref }); return { ref, print }; }
