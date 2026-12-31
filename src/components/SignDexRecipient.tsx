import * as React from "react";
import { Icon } from "@fluentui/react";

import { RecipientCard, isRecipientComplete } from "./SignDexWizardShared";
import type {
  ISignDexCredit,
  ISignDexGroup,
  ISignDexRecipient,
  SignOrderMode,
  SigningMode,
} from "./SignDexWizardTypes";
import { MAX_RECIPIENTS } from "./SignDexWizardTypes";

// Works whether the scss loader returns the class map directly or as `.default`
const _rs = require("../SignDexRecipientWizardDialog.module.scss");
const styles: any = _rs && _rs.default ? _rs.default : _rs;

export interface ISignDexRecipientStepProps {
  signOrder: SignOrderMode;
  recipients: ISignDexRecipient[];
  onToggleSignOrder: (checked: boolean) => void;
  onAddRecipient: () => void;
  onUpdateRecipient: (id: string, patch: Partial<ISignDexRecipient>) => void;
  onMoveRecipient: (dragIndex: number, hoverIndex: number) => void;
  onRemoveRecipient: (id: string) => void;
  onAddGroup?: () => void;
  groups?: ISignDexGroup[];
  groupsLoading?: boolean;

  // Signing mode (state lives in the wizard dialog)
  signingMode: SigningMode;
  onSigningModeChange: (mode: SigningMode) => void;
  availableCredits: ISignDexCredit[];
  selectedSignatureType: string;
  onSignatureTypeChange: (type: string) => void;
}

export default class SignDexRecipientStep extends React.Component<
  ISignDexRecipientStepProps,
  {}
> {
  public render(): JSX.Element {
    const { signOrder, recipients, signingMode } = this.props;
    const inOrder = signOrder === "in_order";
    const orderAvailable = recipients.length >= 2;
    const orderOn = inOrder && orderAvailable;

    // "Add recipient" / "Add group" unlock once the last row is complete
    const lastRecipient = recipients[recipients.length - 1];
    let canAdd = recipients.length < MAX_RECIPIENTS;
    if (canAdd && lastRecipient) {
      canAdd =
        lastRecipient.kind === "group"
          ? !!lastRecipient.groupId
          : isRecipientComplete(lastRecipient);
    }

    return (
      <div className={styles.stepContent}>
        {/* 1. HEADER ROW */}
        <div className={styles.stepHeaderRow}>
          <div>
            <h2 className={styles.stepTitle}>Who needs to sign?</h2>
            <p className={styles.stepSubtitle}>
              Add recipients and choose how your document moves between them.
            </p>
          </div>

          <div className={styles.signOrderToggle}>
            <span
              className={`${styles.signOrderToggleLabel} ${
                orderAvailable ? "" : styles.signOrderToggleLabelDisabled
              }`}
            >
              Set signing order
            </span>
            <label
              className={styles.toggleSwitch}
              title={
                orderAvailable ? "" : "Add a recipient to set the signing order"
              }
            >
              <input
                type="checkbox"
                checked={orderOn}
                onChange={(e) => {
                  const checked = e.target.checked;
                  if (!checked) {
                    // "Needs to Approve" only exists when signing order is on
                    recipients
                      .filter((r) => r.role === "NeedsToApprove")
                      .forEach((r) =>
                        this.props.onUpdateRecipient(r.id, {
                          role: "NeedsToSign",
                        }),
                      );
                  }
                  this.props.onToggleSignOrder(checked);
                }}
                disabled={!orderAvailable}
              />
              <span className={styles.toggleSlider} />
            </label>
          </div>
        </div>

        {/* 2. RECIPIENTS LIST (draggable) */}
        {recipients.map((recipient, idx) => (
          <RecipientCard
            key={recipient.id}
            index={idx}
            recipient={recipient}
            allRecipients={recipients}
            canMove={orderOn}
            canRemove={recipients.length > 1}
            showNumber={true}
            canApprove={inOrder}
            onUpdate={this.props.onUpdateRecipient}
            onMoveRecipient={this.props.onMoveRecipient}
            onRemove={this.props.onRemoveRecipient}
            groups={this.props.groups}
            groupsLoading={this.props.groupsLoading}
          />
        ))}

        {/* 3. ADD RECIPIENT / ADD GROUP */}
        <div className={styles.addRecipientBar}>
          <button
            className={styles.addRecipientButton}
            onClick={this.props.onAddRecipient}
            disabled={!canAdd}
            type="button"
            title={
              canAdd
                ? "Add another recipient"
                : "Complete the current row first"
            }
          >
            <Icon iconName="Add" /> Add recipient
          </button>
          <button
            className={styles.addRecipientButton}
            onClick={this.props.onAddGroup}
            disabled={!this.props.onAddGroup || !canAdd}
            type="button"
            title={
              !this.props.onAddGroup
                ? "Groups are not available yet"
                : canAdd
                  ? "Add a group"
                  : "Complete the current row first"
            }
          >
            <Icon iconName="Add" /> Add group
          </button>
        </div>

        {/* 4. SIGNING MODE */}
        <div className={styles.signingModeSection}>
          <div className={styles.signingModeHeader}>
            <div>
              <h3 className={styles.signingModeTitle}>Signing mode</h3>
              <p className={styles.signingModeSubtitle}>
                For everyday agreements. Add the fields you need.
              </p>
            </div>

            <div className={styles.modeToggleGroup}>
              <button
                type="button"
                className={`${styles.modeToggleBtn} ${
                  signingMode === "standard" ? styles.active : ""
                }`}
                onClick={() => this.props.onSigningModeChange("standard")}
              >
                Standard
              </button>
              <button
                type="button"
                className={`${styles.modeToggleBtn} ${
                  signingMode === "cfr11" ? styles.active : ""
                }`}
                onClick={() => this.props.onSigningModeChange("cfr11")}
              >
                21 CFR Part 11
              </button>
              <button
                type="button"
                className={styles.modeToggleBtn}
                style={{ padding: "6px 8px" }}
                title="Info"
              >
                <Icon iconName="Info" />
              </button>
            </div>
          </div>

          <div className={styles.sectionLabel} style={{ marginBottom: 12 }}>
            CHOOSE SIGNATURE TYPE
          </div>

          <div className={styles.signatureTypeGrid}>
            {/* SignDex ID (always available) */}
            <div
              className={`${styles.sigCard} ${
                this.props.selectedSignatureType === "INTERNAL"
                  ? styles.active
                  : ""
              }`}
              onClick={() => this.props.onSignatureTypeChange("INTERNAL")}
            >
              <div className={styles.sigCardTitle}>SignDex ID</div>
              <div className={styles.sigCardDesc}>
                Fast, internal digital signatures for standard agreements.
              </div>
              <div className={styles.sigCardBadge}>Standard trust</div>
            </div>

            {/* Other providers come from the billing credits API */}
            {this.props.availableCredits.map((credit) => (
              <div
                key={credit.caProviderId}
                className={`${styles.sigCard} ${
                  this.props.selectedSignatureType === credit.providerCode
                    ? styles.active
                    : ""
                }`}
                onClick={() =>
                  this.props.onSignatureTypeChange(credit.providerCode)
                }
              >
                <div className={styles.sigCardTitle}>{credit.providerName}</div>
                <div className={styles.sigCardDesc}>
                  Trusted CA for compliance with government-verified identity
                  check.
                </div>
                <div className={styles.sigCardCredits}>
                  {credit.available} credits available
                </div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 12, color: "#605e5c", marginTop: 12 }}>
            Trusted ID and AATL-enabled signing remain available according to
            your existing provider configuration and entitlements.
          </div>
        </div>
      </div>
    );
  }
}