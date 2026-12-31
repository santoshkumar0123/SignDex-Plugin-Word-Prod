/* eslint-disable no-undef */

const devCerts = require("office-addin-dev-certs");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const webpack = require("webpack");

const urlDev = "https://localhost:3000/";
const urlProd = "https://dev.signdex.io/"; // CHANGE THIS TO YOUR PRODUCTION DEPLOYMENT LOCATION

async function getHttpsOptions() {
  const httpsOptions = await devCerts.getHttpsServerOptions();
  return { ca: httpsOptions.ca, key: httpsOptions.key, cert: httpsOptions.cert };
}

module.exports = async (env, options) => {
  const dev = options.mode === "development";
  const config = {
    devtool: "source-map",
    entry: {
      polyfill: ["core-js/stable", "regenerator-runtime/runtime"],
      react: ["react", "react-dom"],
      taskpane: {
        import: ["./src/taskpane/taskpane.tsx", "./src/taskpane/taskpane.html"],
        dependOn: "react",
      },
      commands: "./src/commands/commands.ts",
      // 👇 Add the scss files directly to the dialog entry
      dialog: {
        import: [
      "./src/dialogs/dialog.tsx",
      "./src/SignDexLoginDialog.module.scss", // 👈 Add this
      "./src/SignDexRecipientWizardDialog.module.scss", // 👈 Add this
      "./src/SignatureStatusDialog.module.scss", // 👈 Add this
      "./src/StatusFilterDropdown.module.scss", // 👈 Add this
    ],
        dependOn: "react",
      },
    },
    output: {
      clean: true,
    },
    resolve: {
      extensions: [".ts", ".tsx", ".html", ".js"],
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          exclude: /node_modules/,
          use: {
            loader: "babel-loader",
          },
        },
        {
          test: /\.tsx?$/,
          exclude: /node_modules/,
          use: ["ts-loader"],
        },
        {
          test: /\.html$/,
          exclude: /node_modules/,
          use: "html-loader",
        },
        {
          test: /\.(png|jpg|jpeg|ttf|woff|woff2|gif|ico)$/,
          type: "asset/resource",
          generator: {
            filename: "assets/[name][ext][query]",
          },
        },
        // ─────────────────────────────────────────────────────────────
        // SCSS / CSS — with CSS Modules for `*.module.scss` and `*.module.css`
        // ─────────────────────────────────────────────────────────────
        {
          test: /\.module\.(scss|sass|css)$/i,
          exclude: /node_modules/,
          use: [
            // 1. Inlines the CSS into the JS bundle so it works in the Dialog window
            { loader: "style-loader" },
            {
              loader: "css-loader",
              options: {
                modules: {
                  localIdentName: dev ? "[name]__[local]__[hash:base64:5]" : "[hash:base64:5]",
                  exportLocalsConvention: "camelCaseOnly", // 👈 Ensures styles.loginContainer works
                },
                importLoaders: 1,
                sourceMap: dev,
              },
            },
            // 3. Compiles SCSS to CSS
            {
              loader: "sass-loader",
              options: { sourceMap: dev },
            },
          ],
        },
        {
          test: /\.(scss|sass|css)$/i,
          exclude: /\.module\.(scss|sass|css)$/i,
          use: [
            { loader: "style-loader" },
            {
              loader: "css-loader",
              options: {
                importLoaders: 1,
                sourceMap: dev,
              },
            },
            {
              loader: "sass-loader",
              options: { sourceMap: dev },
            },
          ],
        },
      ],
    },
    plugins: [
      new HtmlWebpackPlugin({
        filename: "taskpane.html",
        template: "./src/taskpane/taskpane.html",
        chunks: ["polyfill", "taskpane", "react"],
      }),
      new CopyWebpackPlugin({
        patterns: [
          {
            from: "assets/*",
            to: "assets/[name][ext][query]",
          },
          {
            from: "manifest*.xml",
            to: "[name]" + "[ext]",
            transform(content) {
              if (dev) {
                return content;
              } else {
                return content.toString().replace(new RegExp(urlDev, "g"), urlProd);
              }
            },
          },
        ],
      }),
      new HtmlWebpackPlugin({
        filename: "commands.html",
        template: "./src/commands/commands.html",
        chunks: ["polyfill", "commands"],
      }),
      new webpack.ProvidePlugin({
        Promise: ["es6-promise", "Promise"],
      }),
      new HtmlWebpackPlugin({
        filename: "dialog.html",
        template: "./src/dialogs/dialog.html",
        chunks: ["polyfill", "react", "dialog"],
      }),
    ],
        devServer: {
      hot: true,
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
      proxy: [
        {
          context: ['/api'],
          target: 'https://dev.signdex.io',
          changeOrigin: true,
          secure: false,
          pathRewrite: { '^/api': '' }, 
        },
      ],
      server: {
        type: "https",
        options:
          env.WEBPACK_BUILD || options.https !== undefined
            ? options.https
            : await getHttpsOptions(),
      },
      port: process.env.npm_package_config_dev_server_port || 3000,
    },
  };

  return config;
};
