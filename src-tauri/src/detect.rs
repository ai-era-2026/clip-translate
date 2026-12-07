//! Language detection: decide whether text is Chinese (translate to English)
//! or English (translate to Chinese) by the share of CJK characters.

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum Direction {
    #[serde(rename = "zh-en")]
    ZhToEn,
    #[serde(rename = "en-zh")]
    EnToZh,
}

/// CJK Unified Ideographs plus Extension A and the compatibility block.
pub fn is_cjk(c: char) -> bool {
    matches!(c as u32, 0x4E00..=0x9FFF | 0x3400..=0x4DBF | 0xF900..=0xFAFF)
}

/// Share of CJK characters among the "letter" characters (CJK + Latin letters).
/// Digits, punctuation and whitespace are ignored.
pub fn cjk_ratio(text: &str) -> f32 {
    let mut cjk = 0usize;
    let mut latin = 0usize;
    for c in text.chars() {
        if is_cjk(c) {
            cjk += 1;
        } else if c.is_ascii_alphabetic() {
            latin += 1;
        }
    }
    if cjk + latin == 0 {
        return 0.0;
    }
    cjk as f32 / (cjk + latin) as f32
}

/// Chinese if more than 30% of the letters are CJK characters.
pub fn detect(text: &str) -> Direction {
    if cjk_ratio(text) > 0.3 {
        Direction::ZhToEn
    } else {
        Direction::EnToZh
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_chinese() {
        assert_eq!(detect("今天天气很好"), Direction::ZhToEn);
    }

    #[test]
    fn plain_english() {
        assert_eq!(detect("The weather is nice today."), Direction::EnToZh);
    }

    #[test]
    fn chinese_with_some_english_terms() {
        // 9 CJK vs 3 Latin letters => Chinese
        assert_eq!(detect("我在用 API 调用这个服务"), Direction::ZhToEn);
    }

    #[test]
    fn english_with_one_chinese_word() {
        assert_eq!(detect("I love eating 饺子 with my family at home"), Direction::EnToZh);
    }

    #[test]
    fn numbers_only_default_to_english() {
        assert_eq!(detect("12345 !!!"), Direction::EnToZh);
    }
}
