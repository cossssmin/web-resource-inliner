import path from "node:path";
import { htmlUnescape } from "escape-goat";
import * as htmlparser from "htmlparser2";
import inline from "./util.js";
import { inlineCss } from "./css.js";
import { findTags, getAttributes, removeAttributes } from "./tags.js";

export default function html( options, callback )
{
    const settings = Object.assign( {}, inline.defaults, options );

    return inline.handleResult( inlineHtml( settings, inline.createLoader( settings ) ), settings, callback );
}

async function inlineHtml( settings, load )
{
    const content = settings.fileContent;
    const inlineAttributeRegex = new RegExp( `^(?:${ settings.inlineAttribute })(?:-ignore)?$`, "i" );
    const inlineAttributeIgnoreRegex = new RegExp( `^(?:${ settings.inlineAttribute })-ignore$`, "i" );
    const tags = findTags( content, settings.inlineAttribute );
    const svgs = new Map();
    const edits = [];

    const isInlineAttribute = ( { name } ) => inlineAttributeRegex.test( name );
    const isIgnoreAttribute = ( { name } ) => inlineAttributeIgnoreRegex.test( name );

    const replaceTags = ( nameRegex, limit, replace ) =>
    {
        for( const tag of tags )
        {
            if( nameRegex.test( tag.name ) && !tag.attributes.some( isIgnoreAttribute ) && ( limit || tag.attributes.some( isInlineAttribute ) ) )
            {
                edits.push( replaceTag( tag, replace ) );
            }
        }
    };

    const replaceTag = async ( tag, replace ) =>
    {
        const edit = await replace( tag );

        // In a comment or an element like <textarea>, what comes after its end would turn into markup
        return edit && tag.closes && edit.text.search( tag.closes ) !== -1 ? null : edit;
    };

    const openTag = ( name, tag, isReplaced ) =>
    {
        const attrs = getAttributes( content, tag, ( attribute ) => isInlineAttribute( attribute ) || attribute.isQuoted && isReplaced( attribute ) );
        return `<${ name }${ attrs ? " " + attrs : "" }`;
    };

    const replaceScript = async ( tag ) =>
    {
        const src = getUrl( tag, /^src$/i );
        if( !src || !tag.elementEnd )
        {
            return null;
        }

        const script = await transform( await load.text( src ), settings.scriptTransform );
        if( !script || inline.isTooLarge( script, settings.scripts ) )
        {
            return null;
        }

        return {
            start: tag.start,
            end: tag.elementEnd,
            text: `${ openTag( "script", tag, isSourceAttribute ) }>\n${ escapeScriptEnd( script.toString() ) }\n</script>`,
            files: inline.getLocalFiles( src, settings )
        };
    };

    const replaceLink = async ( tag ) =>
    {
        const src = getUrl( tag, /^href$/ );
        if( !src || !/stylesheet/i.test( content.slice( tag.start, tag.end ) ) )
        {
            return null;
        }

        const link = await transform( await load.text( src ), settings.linkTransform );
        if( !link || inline.isTooLarge( link, settings.links ) )
        {
            return null;
        }

        const css = await inlineCss( Object.assign( {}, settings, {
            fileContent: link.toString(),
            rebaseRelativeTo: inline.isRemotePath( src ) && !inline.isRemotePath( settings.relativeTo ) ? src : path.relative( settings.relativeTo, settings.rebaseRelativeTo || path.join( settings.relativeTo, src, ".." + path.sep ) )
        } ), load );

        const escaped = escapeScriptEnd( css.content )
            .replace( /<\/(?=style)/gi, "<\\/" ) // Would close the <style> tag
            .replace( /\/\*[\s]*--[\s]*>*/gm, "/* - ->" );

        return {
            start: tag.start,
            end: tag.end,
            text: `${ openTag( "style", tag, ( { name } ) => /^(?:href|rel)$/.test( name ) ) }>\n${ escaped }\n</style>`,
            files: [ ...inline.getLocalFiles( src, settings ), ...css.files ]
        };
    };

    const replaceImg = async ( tag ) =>
    {
        const src = getUrl( tag, /^src$/ );
        const datauri = src && await load.file( src );
        if( !datauri || inline.isTooLarge( datauri, settings.images ) )
        {
            return null;
        }

        // Remote servers control the MIME type, so it can contain anything
        const escaped = String( datauri ).replace( /"/g, "&quot;" ).replace( /</g, "&lt;" );

        return {
            start: tag.start,
            end: tag.end,
            text: `${ openTag( "img", tag, isSourceAttribute ) } src="${ escaped }" />`,
            files: inline.getLocalFiles( src, settings )
        };
    };

    const replaceUse = async ( tag ) =>
    {
        const last = tag.attributes.at( -1 );
        const href = last && last.isQuoted && /^xlink:href$/i.test( last.name ) && last.value.match( /^([^"'#]+)#([^"'\s]*)$/ );
        if( !href )
        {
            return null;
        }

        const src = htmlUnescape( href[ 1 ] ).trim();
        const svg = await load.text( src );
        if( !svg || inline.isTooLarge( svg, settings.svgs ) )
        {
            return null;
        }

        if( !svgs.has( src ) )
        {
            svgs.set( src, htmlparser.parseDocument( svg.toString(), { xmlMode: true } ).children );
        }

        const closeRegex = /(?:<\/\s*use>)?/iy;
        closeRegex.lastIndex = tag.end;
        closeRegex.test( content );

        const element = htmlparser.DomUtils.getElements( { id: htmlUnescape( href[ 2 ] ).trim() }, svgs.get( src ) )[ 0 ];
        return element ? {
            start: tag.start,
            end: closeRegex.lastIndex,
            text: htmlparser.DomUtils.getInnerHTML( element ),
            files: inline.getLocalFiles( src, settings )
        } : null;
    };

    replaceTags( /^script$/i, settings.scripts, replaceScript );
    replaceTags( /^link$/, settings.links, replaceLink );
    replaceTags( /^img$/, settings.images, replaceImg );
    replaceTags( /^use$/i, settings.svgs, replaceUse );

    const replacements = await Promise.all( edits );

    for( const tag of tags )
    {
        const removed = tag.attributes.filter( isInlineAttribute );
        if( removed.length )
        {
            // Comes after the replacement of the same tag, so it only applies if there is none
            replacements.push( { start: tag.start, end: tag.end, text: removeAttributes( content, tag, removed ), files: [] } );
        }
    }

    return inline.applyEdits( content, replacements );
}

function getUrl( tag, nameRegex )
{
    const found = tag.attributes.find( ( { name } ) => nameRegex.test( name ) );
    const url = found && found.isQuoted ? htmlUnescape( found.value ).trim() : "";
    return url.startsWith( "#" ) ? "" : url;
}

function isSourceAttribute( { name, value } )
{
    // Other types, like module, change how the browser handles the script
    return /^(?:src|language)$/i.test( name ) || /^type$/i.test( name ) && /^(?:(?:text|application)\/(?:x-)?(?:java|ecma)script)?$/i.test( value );
}

function transform( content, fn )
{
    if( content === null || !fn )
    {
        return content;
    }

    return new Promise( ( resolve, reject ) =>
    {
        fn( content, ( err, transformed ) => err ? reject( err ) : resolve( transformed ) );
    } );
}

function escapeScriptEnd( content )
{
    return content.replace( /<\/(?=script)/gi, "<\\/" ); // Would close the <script> tag
}
