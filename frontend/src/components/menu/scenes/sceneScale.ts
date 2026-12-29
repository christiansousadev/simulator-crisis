import { createContext, type MutableRefObject } from "react";

// screen pixels per scene unit, so the people keep the same line weight and detail rules as in the office
export const SceneScale = createContext<MutableRefObject<number>>({ current: 2 });
