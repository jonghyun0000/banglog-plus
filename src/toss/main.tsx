import { Button as TDSButton } from "@toss/tds-mobile";
import { TDSMobileAITProvider } from "@toss/tds-mobile-ait";
import {
  StrictMode,
  type AriaAttributes,
  type ButtonHTMLAttributes,
} from "react";
import { createRoot } from "react-dom/client";
import App from "../app/App";
import { LanguageProvider } from "../app/language";
import { ButtonRenderer } from "../components/ui/Elements";
import {
  browserNavigation,
  closeMiniApp,
  guestPlatform,
  interceptTossLinks,
  nativeHost,
  onNativeBack,
  pickProblemPhotos,
} from "./platform";
import "./web.css";

type ActionProps = Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "className" | "disabled" | "onClick" | "type"
> &
  AriaAttributes;

function renderTossButton({ children, className, ...props }: ActionProps) {
  return (
    <TDSButton
      {...props}
      color="primary"
      variant={className?.includes("secondary") ? "weak" : "fill"}
      display="block"
      className={className}
      data-banglog-button=""
    >
      {children}
    </TDSButton>
  );
}

const toss = {
  platform: guestPlatform,
  pickPhotos: nativeHost ? pickProblemPhotos : undefined,
  onBack: onNativeBack,
  close: closeMiniApp,
  nativeNavigation: nativeHost && !browserNavigation,
};

document.addEventListener("click", interceptTossLinks, true);
if (import.meta.hot) {
  import.meta.hot.dispose(() =>
    document.removeEventListener("click", interceptTossLinks, true),
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TDSMobileAITProvider fontScaleAvailable brandPrimaryColor="#2563eb">
      <ButtonRenderer.Provider value={renderTossButton}>
        <LanguageProvider fixedLanguage="ko">
          <App toss={toss} />
        </LanguageProvider>
      </ButtonRenderer.Provider>
    </TDSMobileAITProvider>
  </StrictMode>,
);
