export const isLatin = (text: string): boolean => {
    if (!text) return true;
    // This regex checks if the string contains only characters from the Latin script.
    // It includes common accents and symbols used in Latin-based languages.
    // Basic Latin: \u0000-\u007F
    // Latin-1 Supplement: \u0080-\u00FF
    // Latin Extended-A: \u0100-\u017F
    // We allow numbers, punctuation, and whitespace.
    
    // A more aggressive check for "Western" alphabets, ignoring Cyrillic, Arabic, etc.
    // We'll test if the string HAS any non-latin characters that are typically from other blocks.
    const nonLatinRegex = /[^\u0000-\u024F\u1E00-\u1EFF\s\d\p{P}]/u;
    return !nonLatinRegex.test(text);
};

export const filterByLatin = <T extends { name?: string; title?: string; category_name?: string }>(items: T[], enabled: boolean): T[] => {
    if (!enabled) return items;
    return items.filter(item => {
        const text = item.name || item.title || item.category_name || '';
        return isLatin(text);
    });
};
