import * as React from "react";
import { Dropdown } from "@fluentui/react";

// import recipientStyles from "../SignDexRecipientWizardDialog.module.scss";
const sendAndReviewStyles: any = require("../SignDexReviewSendWizardDialog.module.scss");
import { roleLabel } from "./SignDexWizardShared";
import type {
  IPlacedField,
  ISignDexRecipient,
  ISignDexSelectedFile,
} from "./SignDexWizardTypes";

export interface ISignDexReviewAndSendStepProps {
  recipients: ISignDexRecipient[];

  // Kept for prop parity; not shown in this step
  files: ISignDexSelectedFile[];
  placedFields: IPlacedField[];

  envelopName: string;
  envelopExpiryDays: number;
  emailSubject: string;
  messageText: string;

  onEnvelopNameChange: (value: string) => void;
  onEnvelopExpiryChange: (value: number) => void;
  onEmailSubjectChange: (value: string) => void;
  onMessageChange: (value: string) => void;
}

const MAX_MESSAGE_LENGTH = 1000;

export default class SignDexReviewAndSendStep extends React.Component<
  ISignDexReviewAndSendStepProps,
  {}
> {
  public render(): JSX.Element {
    return (
      <div className={sendAndReviewStyles.sendAndReviewContainer}>
        <div className={sendAndReviewStyles.reviewContent}>
          <h2 className={sendAndReviewStyles.stepTitle}>Review &amp; send</h2>
          <p className={sendAndReviewStyles.stepSubtitle}>
            Confirm recipients before sending the document for signature.
          </p>

          {/* ─── RECIPIENTS (single dropdown row) ─── */}
          <div className={sendAndReviewStyles.sectionLabel}>RECIPIENTS</div>
          <div className={sendAndReviewStyles.recipientsDropdownRow}>
            <Dropdown
              selectedKey={this.props.recipients[0]?.id}
              options={this.props.recipients.map((r) => ({
                key: r.id,
                text: `${r.email || "(no email)"} — ${
                  r.fullName || "(no name)"
                } · ${roleLabel(r.role)}`,
              }))}
              styles={{
                root: { width: "100%", maxWidth: "100%" },
                title: {
                  height: 40,
                  lineHeight: "34px",
                  fontSize: 14,
                  minWidth: 0,
                },
                dropdown: { width: "100%", maxWidth: "100%" },
                dropdownItem: { fontSize: 14 },
                callout: { maxWidth: "100%" },
              }}
            />
          </div>

          {/* ─── ENVELOP NAME + EXPIRY (two columns) ─── */}
          <div className={sendAndReviewStyles.twoCol}>
            <div className={sendAndReviewStyles.fieldGroup}>
              <label className={sendAndReviewStyles.fieldLabel}>
                Envelop Name{" "}
                <span className={sendAndReviewStyles.required}>*</span>
              </label>
              <input
                type="text"
                className={sendAndReviewStyles.textInput}
                value={this.props.envelopName}
                onChange={(e) => this.props.onEnvelopNameChange(e.target.value)}
                placeholder="Enter envelop name"
              />
            </div>

            <div className={sendAndReviewStyles.fieldGroup}>
              <label className={sendAndReviewStyles.fieldLabel}>
                Envelop Expiry
              </label>
              <div className={sendAndReviewStyles.daysInputWrap}>
                <input
                  type="number"
                  className={sendAndReviewStyles.textInput}
                  value={this.props.envelopExpiryDays}
                  min={1}
                  max={365}
                  onChange={(e) =>
                    this.props.onEnvelopExpiryChange(
                      Math.max(1, Math.min(365, Number(e.target.value) || 1)),
                    )
                  }
                />
                <span className={sendAndReviewStyles.daysSuffix}>days</span>
              </div>
            </div>
          </div>

          {/* ─── EMAIL SUBJECT ─── */}
          <div className={sendAndReviewStyles.fieldGroup}>
            <label className={sendAndReviewStyles.fieldLabel}>
              Email Subject{" "}
              <span className={sendAndReviewStyles.required}>*</span>
            </label>
            <input
              type="text"
              className={sendAndReviewStyles.textInput}
              value={this.props.emailSubject}
              onChange={(e) => this.props.onEmailSubjectChange(e.target.value)}
              placeholder="Enter email subject"
            />
          </div>

          {/* ─── MESSAGE ─── */}
          <div className={sendAndReviewStyles.fieldGroup}>
            <label className={sendAndReviewStyles.fieldLabel}>Message</label>
            <textarea
              className={sendAndReviewStyles.messageInput}
              value={this.props.messageText}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => this.props.onMessageChange(e.target.value)}
              placeholder="Message"
              rows={6}
            />
            <div className={sendAndReviewStyles.charCount}>
              {this.props.messageText.length} / {MAX_MESSAGE_LENGTH}
            </div>
          </div>
        </div>
      </div>
    );
  }
}
