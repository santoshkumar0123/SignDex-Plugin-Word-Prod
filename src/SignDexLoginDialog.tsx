import * as React from "react";
import * as ReactDOM from "react-dom";
// ✅ Import the type normally
import { BaseDialog, IDialogConfiguration } from "./dialogs/BaseDialog";

import {
  PrimaryButton,
  DefaultButton,
  TextField,
  Icon,
  Spinner,
  SpinnerSize,
  MessageBar,
  MessageBarType,
} from "@fluentui/react";

// import styles from './SignDexLoginDialog.module.scss';
// ✅ Add this
const styles: any = require("./SignDexLoginDialog.module.scss");
import signdexLogo from "../assets/signdex-logo.png";
import { SignDexApiService, ISignDexUser } from "./SignDexApiService";

import { createRoot } from "react-dom/client"; // 👈 Add this to the top imports

// ─── Session-check banner state ───
type SessionBannerState = "idle" | "checking" | "error" | "expired";

interface ISessionBanner {
  state: SessionBannerState;
  message?: string;
}

// ─── Content Props (Internal) ───
interface ISignDexLoginDialogContentProps {
  login: (email: string, password: string) => Promise<ISignDexUser>;
  initialBannerMessage?: string;
  onSessionValid?: (user: ISignDexUser) => void;
}

interface ISignDexLoginDialogContentState {
  email: string;
  password: string;
  isLoggingIn: boolean;
  errorMessage: string;
  sessionBanner: ISessionBanner;
}

// ═══════════════════════════════════════════════
// 1. REACT CONTENT COMPONENT (Internal UI)
// ═══════════════════════════════════════════════
class SignDexLoginDialogContent extends React.Component<
  ISignDexLoginDialogContentProps,
  ISignDexLoginDialogContentState
> {
  private _emailRef = React.createRef<HTMLInputElement>();
  private _passwordRef = React.createRef<HTMLInputElement>();
  constructor(props: ISignDexLoginDialogContentProps) {
    super(props);
    this.state = {
      email: "",
      password: "",
      isLoggingIn: false,
      errorMessage: "",
      sessionBanner: { state: "checking" },
    };
  }

  public async componentDidMount(): Promise<void> {
    setTimeout(() => {
      this._emailRef.current?.focus();
    }, 100);

    // Relogin case
    if (this.props.initialBannerMessage) {
      this.setState({
        sessionBanner: {
          state: "expired",
          message: this.props.initialBannerMessage,
        },
      });
      return;
    }

    // Check session
    try {
      const user = await SignDexApiService.getSession();
      if (user) {
        try {
          const organisation = await SignDexApiService.getOrganisation();
          SignDexApiService.setOrganisationId(organisation.id);
        } catch (orgErr) {
          console.warn("[SignDex] Could not load organisation:", orgErr);
        }
        this.props.onSessionValid?.(user);
        return;
      }
      this.setState({ sessionBanner: { state: "idle" } });
    } catch (err) {
      this.setState({
        sessionBanner: {
          state: "error",
          message:
            err instanceof Error
              ? `Could not verify your session (${err.message}). Please sign in.`
              : "Could not verify your session. Please sign in.",
        },
      });
    }
  }

  public render(): JSX.Element {
    // 👇 ADD THIS DIAGNOSTIC LOG
    console.log("🔍 DIAGNOSTIC - What is styles?", styles);
    console.log(
      "🔍 DIAGNOSTIC - Is loginContainer there?",
      styles ? styles.loginContainer : "STYLES IS UNDEFINED"
    );
    const isBusy = this.state.isLoggingIn || this.state.sessionBanner.state === "checking";

    return (
      <div className={styles.loginContainer}>
        <div className={styles.header}>
          <div className={styles.logo}>
            <img src={signdexLogo} alt="SignDex" className={styles.logoImage} />
          </div>
          <div className={styles.headerText}>
            <div className={styles.title}>Sign in to SignDex</div>
            <div className={styles.subtitle}>Use your SignDex credentials to continue</div>
          </div>
        </div>

        {this.state.sessionBanner.state === "checking" && (
          <div className={styles.sessionBanner} data-state="checking">
            <Spinner
              size={SpinnerSize.small}
              label="Checking logged-in session…"
              styles={{ root: { width: "100%" } }}
            />
          </div>
        )}

        {this.state.sessionBanner.state === "expired" && (
          <MessageBar
            messageBarType={MessageBarType.warning}
            isMultiline={false}
            className={styles.errorBar}
          >
            {this.state.sessionBanner.message || "Your session has expired. Please sign in again."}
          </MessageBar>
        )}

        {this.state.sessionBanner.state === "error" && (
          <MessageBar
            messageBarType={MessageBarType.warning}
            isMultiline={true}
            className={styles.errorBar}
          >
            {this.state.sessionBanner.message || "Could not verify your session. Please sign in."}
          </MessageBar>
        )}

        {this.state.errorMessage && (
          <MessageBar
            messageBarType={MessageBarType.error}
            isMultiline={false}
            dismissButtonAriaLabel="Close"
            className={styles.errorBar}
          >
            {this.state.errorMessage}
          </MessageBar>
        )}

        <div className={styles.form}>
          <TextField
            label="Email"
            type="email"
            placeholder="you@company.com"
            value={this.state.email}
            onChange={this._onEmailChange}
            disabled={isBusy}
            iconProps={{ iconName: "Mail" }}
            required
            autoComplete="email"
            componentRef={this._emailRef as any}
            // 👇 Add this to show the red border if there's an error
            errorMessage={
              this.state.errorMessage && this.state.errorMessage.includes("email")
                ? this.state.errorMessage
                : undefined
            }
          />
          <TextField
            label="Password"
            type="password"
            placeholder="••••••••"
            value={this.state.password}
            onChange={this._onPasswordChange}
            disabled={isBusy}
            iconProps={{ iconName: "Lock" }}
            canRevealPassword
            required
            autoComplete="current-password"
            onKeyDown={this._onPasswordKeyDown}
            componentRef={this._passwordRef as any}
          />
          <div className={styles.forgotRow}>
            <a href="#" className={styles.forgotLink} onClick={this._onForgotPassword}>
              Forgot password?
            </a>
          </div>
        </div>

          <div className={styles.buttonRow}>
          <PrimaryButton
            className={styles.signInButton} // 👈 Apply the new class
            text={this.state.isLoggingIn ? "Signing in..." : "Sign in"}
            onClick={this._onSignInClick}
            disabled={isBusy || !this.state.email || !this.state.password}
          >
            {this.state.isLoggingIn && <Spinner size={SpinnerSize.small} />}
          </PrimaryButton>
        </div>

        <div className={styles.footer}>
          <span>Don't have an account?</span>
          <a
            href="https://dev.signdex.io/signup"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.footerLink}
          >
            Sign up for free
          </a>
        </div>
      </div>
    );
  }

  private _onEmailChange = (
    _e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>,
    newValue?: string
  ): void => {
    this.setState({ email: newValue || "", errorMessage: "" });
  };

  private _onPasswordChange = (
    _e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>,
    newValue?: string
  ): void => {
    this.setState({ password: newValue || "", errorMessage: "" });
  };

  private _onPasswordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Enter" && !this.state.isLoggingIn) {
      this._handleLogin().catch(() => {});
    }
  };

  private _onSignInClick = (): void => {
    this._handleLogin().catch(() => {});
  };

  private _onForgotPassword = (e: React.MouseEvent<HTMLAnchorElement>): void => {
    e.preventDefault();
    window.open("https://dev.signdex.io/forgot-password", "_blank");
  };

  private _handleLogin = async (): Promise<void> => {
    if (this.state.isLoggingIn) return;

    const email = this.state.email.trim();
    const password = this.state.password;

    if (!email) {
      this.setState({ errorMessage: "Please enter your email address." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.setState({ errorMessage: "Please enter a valid email address." });
      return;
    }
    if (!password) {
      this.setState({ errorMessage: "Please enter your password." });
      return;
    }

    this.setState({
      isLoggingIn: true,
      errorMessage: "",
      sessionBanner: { state: "idle" },
    });

    try {
      await this.props.login(email, password);
    } catch (err) {
      this.setState({
        isLoggingIn: false,
        errorMessage: err instanceof Error ? err.message : "Login failed. Please try again.",
      });
    }
  };
}

// ═══════════════════════════════════════════════
// 2. BASE DIALOG WRAPPER (Office Dialog Window)
// ═══════════════════════════════════════════════

export default class SignDexLoginDialog extends BaseDialog {
  public onLoginSuccess?: (user: ISignDexUser) => void;
  public initialBannerMessage?: string;
  constructor() {
    super();
    console.log(
      "[SignDexLoginDialog] constructor called, initialBannerMessage:",
      this.initialBannerMessage
    );
  }
  public render(el: HTMLElement): void {
    const root = createRoot(el);
    root.render(
      <SignDexLoginDialogContent
        login={this._login}
        initialBannerMessage={this.initialBannerMessage}
        onSessionValid={this._onSessionValid}
      />
    );
  }

  public getConfig(): IDialogConfiguration {
    return { width: 36, height: 75 };
  }

  protected onAfterClose(): void {
    // No-op
  }

  /**
   * Called by the content component when an existing session is found
   * to be valid — skips the login form and immediately fires onLoginSuccess.
   */
  private _onSessionValid = async (user: ISignDexUser): Promise<void> => {
    // Ensure the org ID is populated (login flow normally does this)
    try {
      const organisation = await SignDexApiService.getOrganisation();
      SignDexApiService.setOrganisationId(organisation.id);
      console.log("[SignDex] Session reused. Org:", organisation.id);
    } catch (orgErr) {
      console.warn(
        "[SignDex] Could not load organisation on session reuse:",
        orgErr,
      );
    }

    if (this.onLoginSuccess) {
      try {
        this.onLoginSuccess(user);
      } catch (err) {
        console.error("[SignDex] onLoginSuccess callback threw:", err);
      }
    }

    await this.close();
  };

  private _login = async (email: string, password: string): Promise<ISignDexUser> => {
    const user = await SignDexApiService.login(email, password);

    // 👇 Changed to localStorage so the Status Dialog can see it
    localStorage.setItem("signdex_user", JSON.stringify(user));
    localStorage.setItem("signdex_login_time", Date.now().toString());
    localStorage.setItem("signdex_credentials", JSON.stringify({ email, password }));

    console.log("[SignDex] Logged in:", user.email, "Roles:", user.roles);

    try {
      const organisation = await SignDexApiService.getOrganisation();
      SignDexApiService.setOrganisationId(organisation.id);
      console.log("[SignDex] Organisation:", organisation.id, organisation.name);
    } catch (orgErr) {
      console.warn("[SignDex] Could not load organisation:", orgErr);
    }

    if (this.onLoginSuccess) {
      try {
        this.onLoginSuccess(user);
      } catch (err) {
        console.error("[SignDex] onLoginSuccess callback threw:", err);
      }
    }

    await this.close();

    return user;
  };
}
