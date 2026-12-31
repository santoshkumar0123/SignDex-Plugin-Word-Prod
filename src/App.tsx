// import * as React from 'react';
// import { Button, Stack } from '@fluentui/react';

// import SignDexLoginDialog from './SignDexLoginDialog';
// import SignDexWizardDialog from './SignDexWizardDialog';
// import SignatureStatusDialog from './SignatureStatusDialog';
// import { SignDexApiService } from './SignDexApiService';

// export interface AppProps {
//   title: string;
//   isOfficeInitialized: boolean;
// }

// interface AppState {
//   showLogin: boolean;
//   showWizard: boolean;
//   showStatus: boolean;
//   loginBanner?: string;
// }

// export default class App extends React.Component<AppProps, AppState> {
//   constructor(props: AppProps) {
//     super(props);
//     this.state = {
//       showLogin: false,
//       showWizard: false,
//       showStatus: false,
//     };
//   }

//   public componentDidMount(): void {
//     window.addEventListener('signdex:open-sign-flow', this._openSignFlow);
//     window.addEventListener(
//       'signdex:open-status-dialog',
//       this._openStatusDialog,
//     );
//   }

//   public componentWillUnmount(): void {
//     window.removeEventListener('signdex:open-sign-flow', this._openSignFlow);
//     window.removeEventListener(
//       'signdex:open-status-dialog',
//       this._openStatusDialog,
//     );
//   }

//   private _openSignFlow = async (): Promise<void> => {
//     const user = await SignDexApiService.getSession().catch(() => null);
//     if (user) {
//       this.setState({ showWizard: true });
//     } else {
//       this.setState({ showLogin: true, loginBanner: undefined });
//     }
//   };

//   private _openStatusDialog = (): void => {
//     this.setState({ showStatus: true });
//   };

//   public render(): JSX.Element {
//     if (!this.props.isOfficeInitialized) {
//       return <div>Loading Office...</div>;
//     }

//     return (
//       <div style={{ padding: 20 }}>
//         <h2>SignDex</h2>
//         <Stack tokens={{ childrenGap: 10 }}>
//           <Button
//             primary
//             text="Sign with SignDex"
//             onClick={() => {
//               this._openSignFlow().catch(console.error);
//             }}
//           />
//           <Button
//             text="Signature Status"
//             onClick={this._openStatusDialog}
//           />
//         </Stack>

//         {/* ── Login ── */}
//         <SignDexLoginDialog
//           isOpen={this.state.showLogin}
//           initialBannerMessage={this.state.loginBanner}
//           onClose={() => this.setState({ showLogin: false })}
//           onLoginSuccess={() => {
//             this.setState({ showLogin: false });
//             setTimeout(
//               () => this.setState({ showWizard: true }),
//               100,
//             );
//           }}
//         />

//         {/* ── Wizard ── */}
//         <SignDexWizardDialog
//           isOpen={this.state.showWizard}
//           selectedFile={/* build from Word */ this._getWordFile()}
//           onClose={() => this.setState({ showWizard: false })}
//         />

//         {/* ── Status ── */}
//         <SignatureStatusDialog
//           isOpen={this.state.showStatus}
//           onClose={() => this.setState({ showStatus: false })}
//           onLoginRequired={() => {
//             this.setState({
//               showStatus: false,
//               showLogin: true,
//               loginBanner:
//                 'Your session has expired. Please sign in again.',
//             });
//           }}
//         />
//       </div>
//     );
//   }

//   private _getWordFile = () => ({
//     id: crypto.randomUUID(),
//     name: 'Document',
//     size: '—',
//     pageCount: '—',
//     library: 'Current document',
//     currentVersion: 'Draft',
//     sender: 'You',
//   });
// }



















// // import * as React from "react";
// // import Header from "./taskpane/components/Header";
// // import HeroList, { HeroListItem } from "./taskpane/components/HeroList";
// // import TextInsertion from "./taskpane/components/TextInsertion";
// // import { makeStyles } from "@fluentui/react-components";
// // import { Ribbon24Regular, LockOpen24Regular, DesignIdeas24Regular } from "@fluentui/react-icons";
// // import { insertText } from "./taskpane/taskpane";

// // interface AppProps {
// //   title: string;
// // }

// // const useStyles = makeStyles({
// //   root: {
// //     minHeight: "100vh",
// //   },
// // });

// // const App: React.FC<AppProps> = (props: AppProps) => {
// //   const styles = useStyles();
// //   // The list items are static and won't change at runtime,
// //   // so this should be an ordinary const, not a part of state.
// //   const listItems: HeroListItem[] = [
// //     {
// //       icon: <Ribbon24Regular />,
// //       primaryText: "Achieve more with Office integration",
// //     },
// //     {
// //       icon: <LockOpen24Regular />,
// //       primaryText: "Unlock features and functionality",
// //     },
// //     {
// //       icon: <DesignIdeas24Regular />,
// //       primaryText: "Create and visualize like a pro",
// //     },
// //   ];

// //   return (
// //     <div className={styles.root}>
// //       <Header logo="assets/logo-filled.png" title={props.title} message="Welcome" />
// //       <HeroList message="Discover what this add-in can do for you today!" items={listItems} />
// //       <TextInsertion insertText={insertText} />
// //     </div>
// //   );
// // };

// // export default App;
