"use strict";

module.exports = { findTags, getAttributes, removeAttributes };

const SPACE = "\\t\\n\\f\\r ";
const SLASH = 47;
const EQUALS = 61;
const GREATER_THAN = 62;

const resourceRegex = new RegExp( `<(?:script|link|img|use)(?=[${ SPACE }/>])`, "i" );

const emptyCommentRegex = /-?>/y;
const commentEndRegex = /--!?>/g;
const scriptMarkupRegex = new RegExp( `<!--|-->|</?script(?=[${ SPACE }/>])`, "gi" );

// Browsers read everything up to the end tag of these as text
const textEndRegexes = new Map( [ "script", "style", "textarea", "title", "xmp", "iframe", "noembed", "noframes", "noscript" ].map(
    ( name ) => [ name, new RegExp( `</${ name }(?=[${ SPACE }/>])`, "gi" ) ]
) );

/**
 * Find the tags that can be inlined and those with an inline attribute, in a
 * single pass that reads tags like browsers do. Text that only looks like a
 * tag, for example in an attribute value, is not a tag.
 *
 * Tags in comments and in elements like <script> are also found, but only when
 * they end before the comment or element does.
 *
 * @param  {String} html
 * @param  {String} inlineAttribute - pattern for the name of the attribute
 * @return {Array} tags in document order:
 *   name {String} as written, with a leading slash for end tags
 *   start, end {Number} position of the tag
 *   elementEnd {Number} end of the element, only for a <script> that is closed
 *   attributes {Array} see readAttributes()
 *   closes {RegExp} what ends the comment or element that the tag is in, if any
 */
function findTags( html, inlineAttribute )
{
    const candidateRegex = new RegExp( `${ resourceRegex.source }|(?:${ inlineAttribute })`, "gi" );
    const tags = [];

    let position = 0;
    let candidate = findIndex( html, candidateRegex, position ); // Nothing to find before this
    let end = html.length;
    let closes = null;
    let onlyResources = false;
    let foreignDepth = 0;
    let scriptClose = -1;
    let scriptEnd = 0;

    // Read what comes before a position as a part of its own
    const enter = ( regex, partEnd, isText ) =>
    {
        closes = regex;
        end = partEnd;
        onlyResources = isText;
    };

    while( candidate < html.length )
    {
        if( candidate < position )
        {
            candidate = findIndex( html, candidateRegex, position );
            continue;
        }

        const start = onlyResources ? findResource( html, position, end ) : html.indexOf( "<", position );
        if( start === -1 || start >= end || candidate >= end )
        {
            position = end;
            end = html.length;
            closes = null;
            onlyResources = false;
            continue;
        }

        const isEndTag = html.charCodeAt( start + 1 ) === SLASH;
        const nameStart = isEndTag ? start + 2 : start + 1;

        if( !isLetter( html.charCodeAt( nameStart ) ) )
        {
            if( html.startsWith( "<!--", start ) )
            {
                position = emptyCommentRegex.lastIndex = start + 4;
                if( !closes && emptyCommentRegex.test( html ) )
                {
                    position = emptyCommentRegex.lastIndex;
                }
                else if( !closes )
                {
                    enter( commentEndRegex, findIndex( html, commentEndRegex, position ), false );
                }
            }
            else if( isEndTag || html[ start + 1 ] === "!" || html[ start + 1 ] === "?" )
            {
                position = html.indexOf( ">", start ) + 1 || html.length;
            }
            else
            {
                position = start + 1;
            }
            continue;
        }

        let nameEnd = nameStart;
        while( nameEnd < end && !isNameEnd( html.charCodeAt( nameEnd ) ) )
        {
            nameEnd++;
        }

        const tagEnd = readAttributes( html, nameEnd, end );
        if( tagEnd === -1 )
        {
            position = end; // Never closed, so browsers ignore the rest too
            continue;
        }

        // All names that matter are longer, and most others aren't
        const name = nameEnd - nameStart > 2 ? html.slice( nameStart, nameEnd ).toLowerCase() : "";
        position = tagEnd + 1;

        if( name === "script" && !isEndTag && scriptClose < position )
        {
            scriptClose = findScriptClose( html, position );
            scriptEnd = html.indexOf( ">", scriptClose ) + 1;
        }

        if( candidate < position )
        {
            const attributes = [];
            readAttributes( html, nameEnd, end, attributes );

            // Editing malformed attributes can change how the others are read
            if( !attributes.some( ( attribute ) => /^=|</.test( attribute.name ) ) )
            {
                tags.push( {
                    name: html.slice( start + 1, nameEnd ),
                    start,
                    end: position,
                    elementEnd: name === "script" && scriptEnd <= end ? scriptEnd : 0,
                    attributes,
                    closes
                } );
            }
        }

        if( name === "script" )
        {
            scriptEnd = 0; // Another <script> before it is part of this one
        }

        if( closes )
        {
            continue;
        }

        if( name === "svg" || name === "math" )
        {
            const isSelfClosing = html.charCodeAt( tagEnd - 1 ) === SLASH;
            foreignDepth = isEndTag ? Math.max( foreignDepth - 1, 0 ) : isSelfClosing ? foreignDepth : foreignDepth + 1;
        }
        else if( !isEndTag && !foreignDepth && textEndRegexes.has( name ) )
        {
            // Browsers don't run scripts in <noscript>, but read it as markup without scripting
            const regex = textEndRegexes.get( name );
            enter( regex, name === "script" ? scriptClose : findIndex( html, regex, position ), name !== "noscript" );
        }
    }

    return tags;
}

/**
 * Get the attributes of a tag as they are written, without some of them.
 *
 * @param  {String} html
 * @param  {Object} tag
 * @param  {Function} isRemoved - called with each attribute
 * @return {String}
 */
function getAttributes( html, tag, isRemoved )
{
    let result = "";
    let space = "";
    let position = tag.start;

    for( const attribute of tag.attributes )
    {
        space += html.slice( position, attribute.start );
        position = attribute.end;

        if( !isRemoved( attribute ) )
        {
            result += ( result && space ) + html.slice( attribute.start, attribute.end );
            space = "";
        }
    }

    return result;
}

/**
 * Get a tag without some of its attributes, and without the space before them
 * if that isn't needed.
 *
 * @param  {String} html
 * @param  {Object} tag
 * @param  {Array} removed - attributes of the tag
 * @return {String}
 */
function removeAttributes( html, tag, removed )
{
    let result = "";
    let position = tag.start;

    for( const { start, end } of removed )
    {
        const next = html.charCodeAt( end );
        const isSpaced = isSpace( html.charCodeAt( start - 1 ) ) && ( isSpace( next ) || next === GREATER_THAN );
        result += html.slice( position, isSpaced ? start - 1 : start );
        position = end;
    }

    // What is now at the end of the tag must not turn into "/>" or "-->"
    const isJoined = position === tag.end - 1 && /[-!/]$/.test( result );
    return result + ( isJoined ? " " : "" ) + html.slice( position, tag.end );
}

/**
 * Read attributes up to the end of the tag.
 *
 * @param  {String} html
 * @param  {Number} position - where the name of the tag ends
 * @param  {Number} end - where to stop reading
 * @param  {Array} [attributes] - gets { name, value, isQuoted, start, end } for each attribute
 * @return {Number} position of the ">" that ends the tag, -1 if there is none
 */
function readAttributes( html, position, end, attributes )
{
    while( position < end )
    {
        const code = html.charCodeAt( position );
        if( code === GREATER_THAN )
        {
            return position;
        }
        if( code === SLASH || isSpace( code ) )
        {
            position++;
            continue;
        }

        const start = position++; // A name can start with "="
        while( position < end && html.charCodeAt( position ) !== EQUALS && !isNameEnd( html.charCodeAt( position ) ) )
        {
            position++;
        }

        const nameEnd = position;
        let valueStart = skipSpaces( html, position );
        let valueEnd = valueStart;
        let isQuoted = false;

        if( html.charCodeAt( valueStart ) === EQUALS )
        {
            valueStart = valueEnd = skipSpaces( html, valueStart + 1 );
            const quote = html[ valueStart ];
            isQuoted = quote === "\"" || quote === "'";

            if( isQuoted )
            {
                valueEnd = html.indexOf( quote, ++valueStart );
                if( valueEnd === -1 || valueEnd >= end )
                {
                    return -1;
                }
                position = valueEnd + 1;
            }
            else
            {
                while( valueEnd < end && html.charCodeAt( valueEnd ) !== GREATER_THAN && !isSpace( html.charCodeAt( valueEnd ) ) )
                {
                    valueEnd++;
                }
                position = valueEnd;
            }
        }

        if( attributes )
        {
            attributes.push( {
                name: html.slice( start, nameEnd ),
                value: html.slice( valueStart, valueEnd ),
                isQuoted,
                start,
                // Without the "=" when there is no value, or it would use what comes next as its value
                end: isQuoted || valueEnd > valueStart ? position : nameEnd
            } );
        }
    }

    return -1;
}

function findIndex( html, regex, position )
{
    regex.lastIndex = position;
    const found = regex.exec( html );
    return found ? found.index : html.length;
}

// After "<!--" and "<script" in a script, the next "</script" doesn't close it
function findScriptClose( html, position )
{
    let isEscaped = false;
    let isNested = false;
    let found;

    scriptMarkupRegex.lastIndex = position;
    while( ( found = scriptMarkupRegex.exec( html ) ) )
    {
        if( found[ 0 ] === "<!--" )
        {
            isEscaped = true;
            scriptMarkupRegex.lastIndex -= 2; // The dashes can also be part of "-->"
        }
        else if( found[ 0 ] === "-->" )
        {
            isEscaped = isNested = false;
        }
        else if( found[ 0 ][ 1 ] !== "/" )
        {
            isNested = isEscaped;
        }
        else if( isNested )
        {
            isNested = false;
        }
        else
        {
            return found.index;
        }
    }

    return html.length;
}

function findResource( html, position, end )
{
    const index = html.slice( position, end ).search( resourceRegex );
    return index === -1 ? end : position + index;
}

function skipSpaces( html, position )
{
    while( isSpace( html.charCodeAt( position ) ) )
    {
        position++;
    }
    return position;
}

// Unlike \s, browsers don't separate attributes at other white space
function isSpace( code )
{
    return code <= 32 && ( code === 32 || code === 10 || code === 9 || code === 13 || code === 12 );
}

function isNameEnd( code )
{
    return code === SLASH || code === GREATER_THAN || isSpace( code );
}

function isLetter( code )
{
    return code >= 97 && code <= 122 || code >= 65 && code <= 90;
}
