import path from "node:path"
import { fileURLToPath } from "node:url"
import CopyWebpackPlugin from "copy-webpack-plugin"
import MiniCssExtractPlugin from "mini-css-extract-plugin"
import webpack from "webpack"

const root = path.dirname(fileURLToPath(import.meta.url))
const frontend = path.join(root, "frontend")

class InjectInitialScriptsPlugin {
  apply(compiler) {
    compiler.hooks.compilation.tap("InjectInitialScriptsPlugin", (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: "InjectInitialScriptsPlugin",
          stage: webpack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE,
        },
        () => {
          const asset = compilation.getAsset("index.html")
          if (!asset) return
          const files = []
          const styles = []
          for (const entrypoint of compilation.entrypoints.values()) {
            for (const file of entrypoint.getFiles()) {
              if (file.endsWith(".js") && !files.includes(file)) files.push(file)
              if (file.endsWith(".css") && !styles.includes(file)) styles.push(file)
            }
          }
          const links = styles.map((file) => `    <link rel="stylesheet" href="/${file}" />`).join("\n")
          const scripts = files.map((file) => `    <script src="/${file}"></script>`).join("\n")
          const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <title>FlowGrid</title>
    <script>
      (function () {
        try {
          var p = localStorage.getItem("flowgrid-theme") || "system"
          var d = p === "light" || (p !== "dark" && matchMedia("(prefers-color-scheme: light)").matches) ? "light" : "dark"
          document.documentElement.dataset.theme = d
          document.documentElement.style.colorScheme = d
        } catch (e) {}
      })()
    </script>
${links}
  </head>
  <body>
    <div id="root"></div>
${scripts}
  </body>
</html>
`
          compilation.updateAsset("index.html", new webpack.sources.RawSource(html))
        },
      )
    })
  }
}

export default (_env, argv) => {
  const production = argv.mode === "production"
  return {
    entry: path.join(frontend, "src/main.jsx"),
    output: {
      path: path.join(root, "dist"),
      filename: production ? "assets/[name].[contenthash].js" : "assets/[name].js",
      chunkFilename: production ? "assets/[name].[contenthash].js" : "assets/[name].js",
      publicPath: "/",
      clean: true,
    },
    resolve: {
      extensions: [".jsx", ".js"],
      alias: {
        "@shared": path.join(root, "shared"),
      },
    },
    optimization: {
      runtimeChunk: "single",
      splitChunks: { chunks: "all" },
    },
    performance: {
      maxEntrypointSize: 400000,
      maxAssetSize: 400000,
    },
    module: {
      rules: [
        {
          test: /\.jsx?$/,
          exclude: /node_modules/,
          use: {
            loader: "babel-loader",
            options: {
              presets: [["@babel/preset-react", { runtime: "automatic", development: !production }]],
            },
          },
        },
        {
          test: /\.css$/,
          use: [production ? MiniCssExtractPlugin.loader : "style-loader", "css-loader"],
        },
      ],
    },
    plugins: [
      new CopyWebpackPlugin({
        patterns: [
          { from: path.join(frontend, "public"), to: "." },
          { from: path.join(frontend, "index.html"), to: "index.html" },
        ],
      }),
      new InjectInitialScriptsPlugin(),
      ...(production
        ? [new MiniCssExtractPlugin({
            filename: "assets/[name].[contenthash].css",
            chunkFilename: "assets/[name].[contenthash].css",
          })]
        : []),
    ],
    devServer: {
      host: "127.0.0.1",
      port: 5173,
      historyApiFallback: true,
      hot: true,
      proxy: [
        {
          context: ["/api"],
          target: "http://127.0.0.1:5089",
          changeOrigin: true,
        },
      ],
    },
  }
}
