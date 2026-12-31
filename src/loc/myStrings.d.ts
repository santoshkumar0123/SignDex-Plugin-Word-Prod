declare interface ISendToSignDexCommandSetStrings {
  Command1: string;
  Command2: string;
}

declare module 'SendToSignDexCommandSetStrings' {
  const strings: ISendToSignDexCommandSetStrings;
  export = strings;
}
