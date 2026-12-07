//! Decide whether clipboard text is worth translating automatically.
//! Skips things like URLs, file paths, long blobs and password-like tokens.

pub const MAX_AUTO_CHARS: usize = 2000;

pub fn should_translate(text: &str) -> bool {
    let t = text.trim();
    if t.is_empty() || t.chars().count() > MAX_AUTO_CHARS {
        return false;
    }
    // Needs at least one letter (Latin or CJK).
    if !t.chars().any(|c| c.is_ascii_alphabetic() || crate::detect::is_cjk(c)) {
        return false;
    }
    let single_token = !t.chars().any(char::is_whitespace);
    if single_token {
        let lower = t.to_ascii_lowercase();
        if lower.starts_with("http://")
            || lower.starts_with("https://")
            || lower.starts_with("www.")
            || lower.starts_with("file://")
        {
            return false;
        }
        // Unix / Windows paths
        if t.starts_with('/') || t.starts_with('~') || t.starts_with("\\\\") || t.get(1..3) == Some(":\\") {
            return false;
        }
        // Email addresses
        if t.contains('@') && t.contains('.') {
            return false;
        }
        // Password / token-like: mixes letters with digits or symbols and has no CJK.
        let has_cjk = t.chars().any(crate::detect::is_cjk);
        let has_digit = t.chars().any(|c| c.is_ascii_digit());
        let has_symbol = t.chars().any(|c| !c.is_alphanumeric() && !"-'’.,!?;:".contains(c));
        if !has_cjk && t.len() >= 8 && (has_digit || has_symbol) {
            return false;
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_words_and_sentences() {
        assert!(should_translate("serendipity"));
        assert!(should_translate("It's a piece of cake."));
        assert!(should_translate("你好世界"));
        assert!(should_translate("well-known"));
    }

    #[test]
    fn rejects_noise() {
        assert!(!should_translate("   "));
        assert!(!should_translate("https://example.com/a?b=1"));
        assert!(!should_translate("/usr/local/bin"));
        assert!(!should_translate("C:\\Users\\me"));
        assert!(!should_translate("someone@example.com"));
        assert!(!should_translate("aB3$kd9!xQ"));
        assert!(!should_translate("123456"));
        assert!(!should_translate(&"a ".repeat(1500)));
    }
}
