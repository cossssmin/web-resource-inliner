"use strict";

var path = require( "path" );
var { htmlUnescape } = require( "escape-goat" );
var inline = require( "./util" );
var css = require( "./css" );
var { findTags, getAttributes, removeAttributes } = require( "./tags" );

module.exports = function( options, callback )
{
    var settings = Object.assign( {}, inline.defaults, options );

    var content = settings.fileContent;
    var tags = findTags( content, settings.inlineAttribute );
    var tasks = [];
    var edits = [];

    var inlineAttributeRegex = new RegExp( `^(?:${ settings.inlineAttribute })(?:-ignore)?$`, "i" );
    var inlineAttributeIgnoreRegex = new RegExp( `^(?:${ settings.inlineAttribute })-ignore$`, "i" );

    var isInlineAttribute = ( attribute ) => inlineAttributeRegex.test( attribute.name );
    var isIgnoreAttribute = ( attribute ) => inlineAttributeIgnoreRegex.test( attribute.name );

    // Tags of each element, which is the same with and without the inline attribute
    var elements = new Map();

    tags.forEach( function( tag )
    {
        tag.text = removeAttributes( content, tag, tag.attributes.filter( isInlineAttribute ) );
        tag.element = tag.text + content.slice( tag.end, tag.elementEnd );
        if( !elements.has( tag.element ) )
        {
            elements.set( tag.element, [] );
        }
        elements.get( tag.element ).push( tag );
    } );

    // Identical elements are all replaced, also when only one has the inline attribute
    function addEdits( element, text )
    {
        ( elements.get( element ) || [] ).forEach( function( tag )
        {
            // In a comment or an element like <textarea>, what comes after its end would turn into markup
            if( !tag.closes || text.search( tag.closes ) === -1 )
            {
                edits.push( { start: tag.start, end: getEnd( tag ), text: text } );
            }
        } );
        elements.delete( element );
    }

    function getEnd( tag )
    {
        var closeRegex = /<\/\s*use>/iy;
        closeRegex.lastIndex = tag.end;
        return /^use$/i.test( tag.name ) && closeRegex.test( content ) ? closeRegex.lastIndex : tag.elementEnd || tag.end;
    }

    function openTag( name, tag, replacedRegex )
    {
        var attrs = getAttributes( content, tag, ( attribute ) => isInlineAttribute( attribute ) || attribute.isQuoted && replacedRegex.test( attribute.name ) );
        return "<" + name + ( attrs ? " " + attrs : "" );
    }

    var replaceScript = function( callback )
    {
        var args = this;

        inline.getTextReplacement( args.src, settings, function( err, content )
        {
            if( err )
            {
                return inline.handleReplaceErr( err, args.src, settings.strict, callback );
            }

            var onTransform = function( err, content )
            {
                if( err )
                {
                    return callback( err );
                }

                if( !content || typeof( args.limit ) === "number" && content.length > args.limit * 1000 )
                {
                    return callback( null );
                }
                var html = escapeScriptEnd( content.toString() );
                html = openTag( "script", args.tag, /^(?:src|language|type)$/i ) + ">\n" + html + "\n</script>";
                addEdits( args.tag.element, html );
                return callback( null );
            };

            if( options.scriptTransform )
            {
                return options.scriptTransform( content, onTransform );
            }
            onTransform( null, content );
        } );
    };

    var replaceLink = function( callback )
    {
        var args = this;

        inline.getTextReplacement( args.src, settings, function( err, content )
        {
            if( err )
            {
                return inline.handleReplaceErr( err, args.src, settings.strict, callback );
            }

            var onTransform = function( err, content )
            {
                if( err )
                {
                    return callback( err );
                }

                if( !content || typeof( args.limit ) === "number" && content.length > args.limit * 1000 )
                {
                    return callback( null );
                }

                var cssOptions = Object.assign( {}, settings, {
                    fileContent: content.toString(),
                    rebaseRelativeTo: inline.isRemotePath( args.src ) && !inline.isRemotePath( settings.relativeTo ) ? args.src : path.relative( settings.relativeTo, settings.rebaseRelativeTo || path.join( settings.relativeTo, args.src, ".." + path.sep ) )
                } );

                css( cssOptions, function( err, content )
                {
                    if( err )
                    {
                        return callback( err );
                    }
                    var html = escapeScriptEnd( content.toString() );
                    html = html.replace( /<\/(?=style)/gi, "<\\/" ); // Would close the <style> tag
                    html = openTag( "style", args.tag, /^(?:href|rel)$/ ) + ">\n" + html.replace( /\/\*[\s]*--[\s]*>*/gm, "/* - ->" ) + "\n</style>";
                    addEdits( args.tag.element, html );
                    return callback( null );
                } );
            };

            if( options.linkTransform )
            {
                return options.linkTransform( content, onTransform );
            }
            onTransform( null, content );
        } );
    };

    var replaceImg = function( callback )
    {
        var args = this;

        inline.getFileReplacement( args.src, settings, function( err, datauriContent )
        {
            if( err )
            {
                return inline.handleReplaceErr( err, args.src, settings.strict, callback );
            }
            if( !datauriContent || typeof( args.limit ) === "number" && datauriContent.length > args.limit * 1000 )
            {
                return callback( null );
            }
            // Remote servers control the MIME type, so it can contain anything
            const src = String( datauriContent ).replace( /"/g, "&quot;" ).replace( /</g, "&lt;" );
            addEdits( args.tag.element, openTag( "img", args.tag, /^(?:src|language|type)$/i ) + " src=\"" + src + "\" />" );
            return callback( null );
        } );
    };

    var replaceSvg = function( callback )
    {
        var args = this;

        inline.getTextReplacement( args.src, settings, function( err, svgContent )
        {
            if( err )
            {
                return inline.handleReplaceErr( err, args.src, settings.strict, callback );
            }
            if( !svgContent || typeof( args.limit ) === "number" && svgContent.length > args.limit * 1000 )
            {
                return callback( null );
            }

            // htmlparser2 is ESM-only: require() fails where require(esm) is disabled
            import( "htmlparser2" ).then( function( htmlparser )
            {
                var handler = new htmlparser.DomHandler( function( err, dom )
                {
                    if( err )
                    {
                        return callback( err );
                    }

                    var svg = htmlparser.DomUtils.getElements( { id: args.id }, dom );
                    if( svg.length )
                    {
                        addEdits( args.tag.element, htmlparser.DomUtils.getInnerHTML( svg[ 0 ] ) );
                    }

                    return callback( null );
                },{ normalizeWhitespace: true } );
                var parser = new htmlparser.Parser( handler, { xmlMode: true } );
                parser.write( svgContent.toString() );
                parser.end();
            } ).catch( callback );
        } );
    };

    function addTasks( nameRegex, limit, getSource, replace )
    {
        tags.forEach( function( tag )
        {
            if( nameRegex.test( tag.name ) && !tag.attributes.some( isIgnoreAttribute ) && ( limit || tag.attributes.some( isInlineAttribute ) ) )
            {
                var source = getSource( tag );
                if( source && source.src && source.src.indexOf( "#" ) !== 0 )
                {
                    tasks.push( replace.bind( { tag: tag, src: source.src, id: source.id, limit: limit } ) );
                }
            }
        } );
    }

    addTasks( /^script$/i, settings.scripts, ( tag ) => tag.elementEnd && getUrl( tag, /^src$/i ), replaceScript );
    addTasks( /^link$/, settings.links, ( tag ) => /stylesheet/i.test( content.slice( tag.start, tag.end ) ) && getUrl( tag, /^href$/ ), replaceLink );
    addTasks( /^img$/, settings.images, ( tag ) => getUrl( tag, /^src$/ ), replaceImg );
    addTasks( /^use$/i, settings.svgs, getSvgUrl, replaceSvg );

    function getResult()
    {
        // These come after the replacement of the same tag, so they only apply if there is none
        return inline.applyEdits( content, edits.concat( tags ) );
    }

    var promises = tasks.map( function( fn )
    {
        return new Promise( function( resolve, reject )
        {
            fn( function( error )
            {
                if ( error ) {
                    reject ( error );
                } else {
                    resolve();
                }
            } );
        } );
    } );

    Promise.all( promises )
        .then( function()
        {
            callback( null, getResult() );
        }, function( error )
        {
            callback( error, getResult() );
        } );
};

function getUrl( tag, nameRegex )
{
    var found = tag.attributes.find( ( attribute ) => nameRegex.test( attribute.name ) );
    return found && found.isQuoted ? { src: htmlUnescape( found.value ).trim() } : null;
}

function getSvgUrl( tag )
{
    var last = tag.attributes[ tag.attributes.length - 1 ];
    var href = last && last.isQuoted && /^xlink:href$/i.test( last.name ) && last.value.match( /^([^"'#]+)#([^"'\s]*)$/ );
    return href ? { src: htmlUnescape( href[ 1 ] ).trim(), id: htmlUnescape( href[ 2 ] ).trim() } : null;
}

function escapeScriptEnd( content )
{
    return content.replace( /<\/(?=script)/gi, "<\\/" ); // Would close the <script> tag
}
