#!/bin/bash
set -e

echo "🔍 בודק כלי סריקה עבור RepoGuard Security..."

if ! command -v brew >/dev/null 2>&1; then
  echo "⚠️  Homebrew לא מותקן. מתקין Homebrew..."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv 2>/dev/null || /usr/local/bin/brew shellenv)"
fi

TOOLS=("git" "gitleaks" "trivy" "semgrep")

for tool in "${TOOLS[@]}"; do
  if command -v "$tool" >/dev/null 2>&1; then
    echo "✅ $tool כבר מותקן ($(command -v "$tool"))"
  else
    echo "📦 מתקין $tool..."
    brew install "$tool"
  fi
done

echo "🎉 כל כלי הסריקה מוכנים!"
