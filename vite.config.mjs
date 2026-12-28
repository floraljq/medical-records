import fs from "node:fs";
export default {
  base: "./",
  publicDir: false,
  server: {
    fs: {
      deny: [
        "**/私人数据/**",
        "**/records.json",
        "**/cases/**",
        "**/.git/**",
        "**/.env*",
        "**/*.{crt,pem}",
      ],
    },
  },
  build: { target: "es2022" },
  plugins: [
    {
      name: "local-pdf-resources",
      generateBundle() {
        const licenses = [
          "react",
          "react-dom",
          "scheduler",
          "lucide-react",
          "fflate",
          "pdfjs-dist",
          "heic-to",
        ].map((pkg) => {
          const root = "node_modules/" + pkg;
          const file = fs.readdirSync(root).find((x) => /^license/i.test(x));
          const meta = JSON.parse(
            fs.readFileSync(root + "/package.json", "utf8"),
          );
          return (
            pkg +
            " " +
            meta.version +
            "  https://www.npmjs.com/package/" +
            pkg +
            "/v/" +
            meta.version +
            "\n" +
            (file ? fs.readFileSync(root + "/" + file, "utf8") : meta.license)
          );
        });
        this.emitFile({
          type: "asset",
          fileName: "assets/licenses.txt",
          source: licenses.join("\n\n"),
        });
        for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
          const root = "node_modules/pdfjs-dist/" + dir;
          for (const file of fs.readdirSync(root)) {
            if (file.startsWith("quickjs")) continue;
            this.emitFile({
              type: "asset",
              fileName: "assets/pdf/" + dir + "/" + file,
              source: fs.readFileSync(root + "/" + file),
            });
          }
        }
      },
    },
  ],
};
