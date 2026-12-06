// COACHLINE shared UI kit — Wave B1-B (FM VIDEO REBUILD).
// Komponen game pengganti kontrol browser bawaan + panel statistik.
// Import CSS sekali di sini; screen agents cukup import dari folder ini:
//   import { GameSelect, GameTabs, GameGauge, StatBar } from "@/components/game/ui-kit";
import "./ui-kit.css";

export { GameSelect } from "./GameSelect";
export type { GameSelectOption } from "./GameSelect";
export { GameToggle } from "./GameToggle";
export { GameCheckbox } from "./GameCheckbox";
export { GameStepper } from "./GameStepper";
export { GameTabs } from "./GameTabs";
export type { GameTab } from "./GameTabs";
export { GameGauge } from "./GameGauge";
export type { GaugeTone } from "./GameGauge";
export { GameModal, ConfirmDialog } from "./GameModal";
export type { GameModalProps, GameModalVariant, GameModalSize, ConfirmDialogProps } from "./GameModal";
export { StatBar } from "./StatBar";
export type { StatTone } from "./StatBar";
export { CountUp } from "./CountUp";
export { showToast, dismissAllToasts } from "./toast";
export { GameButton } from "./GameButton";
export type { GameButtonVariant, GameButtonSize } from "./GameButton";
