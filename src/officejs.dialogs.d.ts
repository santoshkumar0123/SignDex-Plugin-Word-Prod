declare module 'officejs.dialogs' {
  export interface IDialogConfiguration {
    [key: string]: any;
  }

  export class BaseDialog {
    public domElement: HTMLElement;
    public show(): Promise<void>;
    public close(): Promise<void>;
    public render(): void;
    public getConfig(): IDialogConfiguration;
    protected onBeforeOpen(): Promise<void>;
    protected onAfterClose(): void;
  }
}