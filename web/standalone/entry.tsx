// Entry for the one-file tester build (npm run build:standalone). Data is inlined by the build script.
import { createRoot } from "react-dom/client";
import Planner from "../src/app/Planner";
import "../src/app/globals.css";

type Props = Parameters<typeof Planner>[0];
const data = (window as unknown as { __DATA__: Omit<Props, "standalone" | "shared"> }).__DATA__;

createRoot(document.getElementById("root")!).render(<Planner {...data} standalone />);
