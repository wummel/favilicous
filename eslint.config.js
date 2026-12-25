import js from "@eslint/js";
import globals from "globals";

export default [
    js.configs.recommended,
    {
      languageOptions: {
            globals: {
                ...globals.browser,
                ...globals.webextensions,
            }
        },
      rules: {
        "indent": [
            "error",
            4
        ],
        "linebreak-style": [
            "error",
            "unix"
        ],
        "quotes": [
            "error",
            "single"
        ],
        "semi": [
            "error",
            "always"
        ]
      }
    }
];
