const path = require("path");

module.exports = {
  entry: {
    "work-items": "./src/features/work-items/index.tsx",
    "backlog": "./src/features/backlog/index.ts"
  },
  output: {
    filename: "[name].bundle.js",
    path: path.resolve(__dirname, "dist"),
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js"],
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        loader: "ts-loader",
        exclude: /node_modules/,
      }
    ],
  },
  mode: "development"
};
