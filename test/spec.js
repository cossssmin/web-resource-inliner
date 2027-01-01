var { describe, it, beforeEach, mock } = require( "node:test" );
var assert = require( "assert" );
var fs = require( "fs" );
var mime = require( "mime" );
var inline = require( "../src/inline.js" );
var util = require( "../src/util.js" );

// Serve remote URLs from test/cases instead of the network. Fixtures point at
// this repo's old name on raw.githubusercontent.com, and the "(http mocking)"
// tests use example.com. Anything else is a 404.
var remoteFixtures = [
    /^https:\/\/raw\.githubusercontent\.com\/jrit\/html-resource-inline\/[^/]+\/test\/cases\/(.+)$/,
    /^http:\/\/example\.com\/(.+)$/
];

mock.method( globalThis, "fetch", async function( uri )
{
    var file = remoteFixtures
        .map( function( re ) { return re.exec( uri.replace( /\?.*/, "" ) ); } )
        .filter( Boolean )
        .map( function( match ) { return "test/cases/" + match[ 1 ]; } )[ 0 ];

    if( !file || !fs.existsSync( file ) )
    {
        return new Response( null, { status: 404 } );
    }

    return new Response( fs.readFileSync( file ), {
        status: 200,
        headers: { "Content-Type": mime.getType( file ) || "application/octet-stream" }
    } );
} );

beforeEach( function()
{
    globalThis.fetch.mock.resetCalls();
} );

function normalize( contents )
{
    return process.platform === "win32" ? contents.replace( /\r\n/g, "\n" ) : contents;
}

function readFile( file )
{
    return normalize( fs.readFileSync( file, "utf8" ) );
}

function diff( actual, expected )
{
    if( actual === expected )
    {
        return;
    }

    actual = actual.split( "\n" );
    expected = expected.split( "\n" );

    expected.forEach( function( line, i )
    {
        if( !line.length && i === expected.length - 1 )
        {
            return;
        }
        var other = actual[ i ];
        if( line === other )
        {
            console.error( "%d| %j", i + 1, line );
        }
        else
        {
            console.error( "\033[31m%d| %j%s | %j\033[0m", i + 1, line, "", other );
        }
    } );
}

function testEquality( err, result, expected, done )
{
    result = normalize( result );
    diff( result, expected );
    assert( !err );
    assert.equal( result, expected );
    done();
}

describe( "html", function()
{
    describe( "links", function()
    {
        it( "should inline local links", function( t, done )
        {
            var expected = readFile( "test/cases/css_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote links", function( t, done )
        {
            var expected = readFile( "test/cases/css-remote_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-remote.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should keep data: uris as-is", function( t, done )
        {
            var expected = readFile( "test/cases/data-uri.html" );

            inline.html( {
                    fileContent: expected,
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote links with no protocol", function( t, done )
        {
            var expected = readFile( "test/cases/css-remote-no-protocol_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-remote-no-protocol.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote links relative to a url", function( t, done )
        {
            var expected = readFile( "test/cases/css-remote-relative-to-url_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-remote-relative-to-url.html" ),
                    relativeTo: "https://raw.githubusercontent.com/jrit/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline local and remote multiline links", function( t, done )
        {
            var expected = readFile( "test/cases/css-multiline_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-multiline.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should transform links", function( t, done )
        {
            var expected = readFile( "test/cases/css-transform_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-transform.html" ),
                    relativeTo: "test/cases/",
                    linkTransform: function( content, done )
                    {
                        done( null, "/*inserted*/\n" + content );
                    }
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should rebase inline local links relative to", function( t, done )
        {
            var expected = readFile( "test/cases/css-rebase_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-rebase.html" ),
                    relativeTo: "test/cases/",
                    rebaseRelativeTo: "test/cases/assets/fonts"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

    } );

    describe( "scripts", function()
    {
        it( "should inline scripts", function( t, done )
        {
            var expected = readFile( "test/cases/script_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/script.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline multiline scripts", function( t, done )
        {
            var expected = readFile( "test/cases/script-multiline_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/script-multiline.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should transform scripts", function( t, done )
        {
            var expected = readFile( "test/cases/script-transform_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/script-transform.html" ),
                    relativeTo: "test/cases/",
                    scriptTransform: function( content, done )
                    {
                        done( null, content );
                    }
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );
    } );

    describe( "images", function()
    {
        it( "should inline local images", function( t, done )
        {
            var expected = readFile( "test/cases/img_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img.html" ),
                    relativeTo: "test/cases/",
                    images: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote images", function( t, done )
        {
            var expected = readFile( "test/cases/img-remote_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-remote.html" ),
                    relativeTo: "test/cases/",
                    images: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline images in one line", function( t, done )
        {
            var expected = readFile( "test/cases/img-singleline_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-singleline.html" ),
                    relativeTo: "test/cases/",
                    images: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should include based on size", function( t, done )
        {
            var expected = readFile( "test/cases/img-opt-out_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-opt-out.html" ),
                    relativeTo: "test/cases/",
                    images: 8
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should exclude based on size", function( t, done )
        {
            var expected = readFile( "test/cases/img-too-large_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-too-large.html" ),
                    relativeTo: "test/cases/",
                    images: 0.1
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );
    } );

    describe( "svgs", function()
    {
        it( "should inline local svgs", function( t, done )
        {
            var expected = readFile( "test/cases/svg/svg_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/svg/svg.html" ),
                    relativeTo: "test/cases/",
                    svgs: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should include based on size", function( t, done )
        {
            var expected = readFile( "test/cases/svg/svg-opt-out_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/svg/svg-opt-out.html" ),
                    relativeTo: "test/cases/",
                    svgs: 8
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should exclude based on size", function( t, done )
        {
            var expected = readFile( "test/cases/svg/svg-too-large_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/svg/svg-too-large.html" ),
                    relativeTo: "test/cases/",
                    svgs: 0.1
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );
    } );

    it( "should inline based on inlineAttribute", function( t, done )
    {
        var expected = readFile( "test/cases/img-opt-in_out.html" );

        inline.html( {
                fileContent: readFile( "test/cases/img-opt-in.html" ),
                relativeTo: "test/cases/",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should exclude based on inlineAttribute", function( t, done )
    {
        var expected = readFile( "test/cases/img-opt-out_out.html" );

        inline.html( {
                fileContent: readFile( "test/cases/img-opt-out.html" ),
                relativeTo: "test/cases/",
                images: true
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should pass HTTP errors up through callbacks when strict", function( t, done )
    {
        inline.html( {
                fileContent: readFile( "test/cases/404.html" ),
                relativeTo: "test/cases/",
                strict: true
            },
            function( err, result )
            {
                assert.equal( err.message, "https://raw.githubusercontent.com/not-a-file.css returned http 404" );
                assert.equal( globalThis.fetch.mock.callCount(), 1 );
                done();
            }
        );
    } );

    it( "should pass missing file errors up through callbacks when strict", function( t, done )
    {
        var expected = readFile( "test/cases/missing-file.html" );

        inline.html( {
                fileContent: readFile( "test/cases/missing-file.html" ),
                relativeTo: "test/cases/",
                strict: true
            },
            function( err, result )
            {
                assert.equal( result, expected );
                assert.equal( !!err, true );
                done();
            }
        );
    } );

    it( "should console.warn HTTP errors when not strict", function( t, done )
    {
        var expected = readFile( "test/cases/404.html" );

        inline.html( {
                fileContent: readFile( "test/cases/404.html" ),
                relativeTo: "test/cases/"
            },
            function( err, result )
            {
                assert.equal( result, expected );
                assert.equal( !!err, false );
                done();
            }
        );
    } );

    it( "should console.warn missing file errors when not strict", function( t, done )
    {
        inline.html( {
                fileContent: readFile( "test/cases/missing-file.html" ),
                relativeTo: "test/cases/"
            },
            function( err, result )
            {
                assert.equal( !!err, false );
                done();
            }
        );
    } );

    it( "should properly escape regex vars before calling replace()", function( t, done )
    {
        inline.html( {
                fileContent: readFile( "test/cases/script-regex-escape.html" ),
                relativeTo: "test/cases/"
            },
            function( err, result )
            {
                assert.equal( result.indexOf( "$&" ) > -1, true );
                done();
            }
        );
    } );

    describe( "(http mocking)", function()
    {
        var baseUrl = "http://example.com/";

        it( "should not try to inline empty links", function( t, done )
        {
            const content = '<link href="" rel="stylesheet" />';

            inline.html( {
                    fileContent: content,
                    strict: false,
                    relativeTo: baseUrl
                },
                function( err, result )
                {
                    testEquality( err, result, content, done );
                }
            );
        } );

        it( "should not try to inline a link that starts with #", function( t, done )
        {
            const content = '<link href="#" rel="stylesheet" /><link href="#aaa" rel="stylesheet" />'
              + '<img src="#" /><img src="#aaa" />'
              + '<a href="#" /><a href="#aaa" />';

            inline.html( {
                    fileContent: content,
                    strict: true
                },
                function( err, result )
                {
                    testEquality( err, result, content, done );
                }
            );
        } );

        it( "should use the base url (relativeTo) to resolve image URLs", function( t, done )
        {
            var expected = readFile( "test/cases/img_out.html" );
            inline.html( {
                fileContent: readFile( "test/cases/img.html" ),
                relativeTo: baseUrl,
                images: true
            }, function( err, result )
            {
                testEquality( err, result, expected, done );
            } );
        } );

        it( "should unescape HTML entities when extracting URLs from attributes", function( t, done )
        {
            inline.html( {
                fileContent: "<img src=\"assets/icon.png?a=b&amp;c='d'\" /><img src=\"assets/icon.png?a=b&amp;c='d'&amp;&amp;\">",
                relativeTo: baseUrl,
                images: true
            }, function( err )
            {
                var uris = globalThis.fetch.mock.calls.map( function( call ) { return call.arguments[ 0 ]; } );
                assert.equal( uris.length, 2 );
                uris.forEach( function( uri ) { assert( !/&\w+;/.test( uri ), uri ); } );
                done( err );
            } );
        } );

        it( "should understand the spaces to the sides of = when parsing attributes", function( t, done )
        {
            inline.html( {
                fileContent: "<img src = \"assets/icon.png\">" +
                    "<script src =\"assets/export.js\"></script>" +
                    "<script src =\n\"assets/export.js?foo=1\"></script>" +
                    "<link href=  \"assets/simple.css\" rel=\"stylesheet\"/>",
                relativeTo: baseUrl,
                scripts: true,
                links: true,
                images: true
            }, function()
            {
                assert.equal( globalThis.fetch.mock.callCount(), 4 );
                done();
            } );
        } );

        it( "should apply the requestResource option", function( t, done )
        {
            var uris = []
            inline.html( {
                fileContent: "<img src=\"assets/icon.png\"><img src=\"assets/icon.png?a=1\">",
                relativeTo: baseUrl,
                scripts: true,
                links: true,
                images: true,
                requestResource: function( options, callback )
                {
                    uris.push( options.uri )
                    callback( null, "image" )
                }
            }, function()
            {
                assert.equal( uris.length, 2 );
                assert.equal( uris[0], "http://example.com/assets/icon.png" );
                assert.equal( uris[1], "http://example.com/assets/icon.png?a=1" );
                done()
            } );
        } );
    } );
} );

describe( "attribute boundaries", () =>
{
    const resources = {
        "a.png": "data:x",
        "spaces.png": "data:x, onerror=alert(1) y",
        "comment.png": "data:image/png--><img onerror=alert(1)>;base64,AAAA",
        "a.js": "var a;",
        "ends.js": "'</script ></SCRIPT/></script\n>'",
        "comment.js": "a-->b",
        "a.css": "a{}"
    };

    const run = ( fileContent, options ) => new Promise( ( resolve, reject ) => inline.html( {
        relativeTo: "http://example.com/",
        requestResource: ( { uri }, callback ) => callback( null, resources[ uri.split( "/" ).pop() ] ),
        fileContent,
        ...options
    }, ( err, result ) => err ? reject( err ) : resolve( result ) ) );

    const img = '<img src="a.png">';
    const inlinedImg = '<img src="data:x" />';
    const script = '<script src="a.js"></script>';
    const inlinedScript = "<script>\nvar a;\n</script>";

    const unchanged = {
        "the inline attribute in other values": `<a name="x data-inline='b" target=" onmouseover=alert(1) y">t</a>`,
        "the ignore attribute in other values": `<a name="x data-inline-ignore='b" target=" onmouseover=alert(1) y">t</a>`,
        "the inline attribute in text": '<p title="use data-inline here">a data-inline b</p>',
        "names that only start with the inline attribute": '<p data-inline-block data-inlined="1">t</p>',
        "tags in attribute values": `<p title="<img src='spaces.png'><script src='a.js'></script><link rel='stylesheet' href='a.css'>">t</p>`,
        "tags in the attribute values of end tags": `<p>t</p title="<img src='spaces.png'>">`,
        "tags in a name": "<p <img src='spaces.png'>",
        "tags that are never closed": '<a title="<img src=\'spaces.png\'>',
        "tags after one that is never closed": `<a title="x> ${ img }`,
        "elements with a name that starts like one that can be inlined": '<img-zoom src="a.png"></img-zoom><link-card href="a.css" rel="stylesheet"></link-card>',
        "end tags": '</img src="a.png">',
        "urls without quotes": "<img src=a.png>",
        "tags with malformed attribute names": `<a b data-inline="1"=' title="' onclick=alert(1) x=">t</a>`,
        "a tag that ends with a comment": `<!--<img src="a.png" alt="--><a title=" src='" name='" onclick=alert(1) '>t</a>`,
        "a tag that ends with a <textarea>": `<textarea><img src="a.png" alt="</textarea><a title=" src='" name='" onclick=alert(1) '>t</a>`,
        "a tag that ends with a <noscript>": `<noscript><a title="</noscript><b title=" data-inline='" name='" onclick=alert(1) '>t</b>`,
        "scripts in a comment that are closed after it": '<!-- <script src="a.js"> --></script>',
        "scripts with an unfinished end tag in a comment": '<!-- <script src="a.js"></script -->',
        "images that would end a comment": "<!-- <img src='comment.png'> -->",
        "scripts that would end a comment": '<!-- <script src="comment.js"></script> -->',
        "an unclosed declaration": "<!x <img src='a.png'",
        "an unclosed tag without quotes": "<a b <img src='a.png' ",
        "tags after an unclosed comment": '<!-- <a title="<img src=\'spaces.png\'>',
        "scripts with a nested script in a comment that isn't closed": '<script src="a.js"><!-- <script></script>'
    };

    Object.entries( unchanged ).forEach( ( [ name, content ] ) =>
    {
        it( `should keep ${ name }`, async () =>
        {
            assert.equal( await run( content ), content );
        } );
    } );

    const changed = {
        "should only remove the src of an image": [
            `<img src="a.png" alt="src='" title=" onerror=alert(1) "><img src="a.png" alt="src='" title='" onerror=alert(1) '>`,
            `<img alt="src='" title=" onerror=alert(1) " src="data:x" /><img alt="src='" title='" onerror=alert(1) ' src="data:x" />`
        ],
        "should only remove the inline attribute of an image": [
            `<img src="a.png" alt="x data-inline='b" title=" onerror=alert(1) y" data-inline>`,
            `<img alt="x data-inline='b" title=" onerror=alert(1) y" src="data:x" />`
        ],
        "should only remove the href and rel of a stylesheet": [
            `<link href="a.css" rel="stylesheet" title="rel='" id=" href='x">`,
            `<style title="rel='" id=" href='x">\na{}\n</style>`
        ],
        "should not use a src in another value as the url": [
            `<img alt=" src='missing.png' " src="a.png">`,
            `<img alt=" src='missing.png' " src="data:x" />`
        ],
        "should not let an attribute without a value use the url as its value": [
            '<img src="spaces.png" alt=>',
            '<img alt src="data:x, onerror=alert(1) y" />'
        ],
        "should only treat HTML white space as white space": [
            '<img src="a.png"\u00a0onerror="alert(1)">',
            '<img \u00a0onerror="alert(1)" src="data:x" />'
        ],
        "should support every kind of HTML white space": [
            '<img\tsrc="a.png"\falt=x\ndata-inline\r\nid=y\r>',
            '<img alt=x\n\r\nid=y src="data:x" />'
        ],
        "should inline tags after a < that is text": [
            `a < b <1 <<${ img }`,
            `a < b <1 <<${ inlinedImg }`
        ],
        "should keep attributes right after the tag name": [
            '<img/alt=" onerror=alert(1) " src="a.png">',
            '<img alt=" onerror=alert(1) " src="data:x" />'
        ],
        "should keep attributes of uppercase scripts": [
            '<SCRIPT ID="a" SRC="a.js"></SCRIPT>',
            '<script ID="a">\nvar a;\n</script>'
        ],
        "should remove inline attributes from any tag": [
            `<a data-inline href="x>y">1</a><b DATA-INLINE-IGNORE='1' id=z>2</b><i data-inline=yes>3</i><u a="1"data-inline b>4</u><s data-inline="1"b>5</s>`,
            `<a href="x>y">1</a><b id=z>2</b><i>3</i><u a="1" b>4</u><s b>5</s>`
        ],
        "should not join what is left of a tag into another end": [
            "<svg / data-inline><br data-inline/><!-- <a -- data-inline> --><!-- <a --! data-inline data-inline-ignore> -->",
            "<svg / ><br /><!-- <a -- > --><!-- <a --! > -->"
        ],
        "should escape every end tag in a script": [
            '<script src="ends.js"></script>',
            "<script>\n'<\\/script ><\\/SCRIPT/><\\/script\n>'\n</script>"
        ],
        "should replace a script up to an end tag with a space": [
            `<script src="a.js"></script ><a title="</script>">t</a>`,
            `${ inlinedScript }<a title="</script>">t</a>`
        ],
        "should not end a script at a nested one in a comment": [
            `<script src="a.js"><!-- <script></script> ${ img }</script>${ img }`,
            inlinedScript + inlinedImg
        ],
        "should end a script after a comment in it": [
            `<script src="a.js"><!-- <script> --></script>${ img }<script><!--></script>${ img }`,
            `${ inlinedScript }${ inlinedImg }<script><!--></script>${ inlinedImg }`
        ],
        "should inline tags in comments": [
            `${ script }<!--[if mso]>${ img }${ script }<![endif]--><!--[if !mso]><!-->${ img }<!--<![endif]-->`,
            `${ inlinedScript }<!--[if mso]>${ inlinedImg }${ inlinedScript }<![endif]--><!--[if !mso]><!-->${ inlinedImg }<!--<![endif]-->`
        ],
        "should inline tags after empty comments and other markup": [
            `<!DOCTYPE html><?xml?><!--><!---></ x>${ img }`,
            `<!DOCTYPE html><?xml?><!--><!---></ x>${ inlinedImg }`
        ],
        "should inline tags after quotes that are text": [
            `<!-- <a title=" --><script>var s = "<a title='";</script><style>/* <a title=" */</style><title><a title="</title>it's ${ img }`,
            `<!-- <a title=" --><script>var s = "<a title='";</script><style>/* <a title=" */</style><title><a title="</title>it's ${ inlinedImg }`
        ],
        "should inline images in a <noscript> with a comment": [
            `<noscript><!-- x -->${ img }</noscript>`,
            `<noscript><!-- x -->${ inlinedImg }</noscript>`
        ],
        "should read elements in SVG as markup": [
            `<svg/><svg><title>t</title><style><a title="</style><img src='spaces.png'>"/></style></svg><style><a title="</style>${ img }`,
            `<svg/><svg><title>t</title><style><a title="</style><img src='spaces.png'>"/></style></svg><style><a title="</style>${ inlinedImg }`
        ]
    };

    Object.entries( changed ).forEach( ( [ name, [ fileContent, expected ] ] ) =>
    {
        it( name, async () =>
        {
            assert.equal( await run( fileContent ), expected );
        } );
    } );

    it( "should only use real attributes to include and exclude tags", async () =>
    {
        assert.equal( await run( '<img src="a.png" alt="data-inline">', { images: false } ), '<img src="a.png" alt="data-inline">' );
        assert.equal( await run( '<img src="a.png" alt="data-inline-ignore">' ), '<img alt="data-inline-ignore" src="data:x" />' );
    } );

    it( "should replace identical elements, but not copies in attribute values", async () =>
    {
        const copy = "<img src='a.png'>";
        assert.equal(
            await run( `<img src='a.png' data-inline>${ copy }<a title="${ copy }">t</a><!-- ${ copy } -->`, { images: false } ),
            `${ inlinedImg }${ inlinedImg }<a title="${ copy }">t</a><!-- ${ inlinedImg } -->`
        );
        assert.equal( await run( `${ script }<script src="a.js">x</script>${ script }` ), inlinedScript.repeat( 3 ) );
    } );

    it( "should inline <use> with and without an end tag", async () =>
    {
        const requestResource = ( options, callback ) => callback( null, '<svg><g id="a"><path d="M0"/></g></svg>' );
        assert.equal(
            await run( '<use xlink:href="a.svg#a"/><use xlink:href="a.svg#a"></use><use xlink:href="#a"/><use/>', { requestResource } ),
            '<path d="M0"></path><path d="M0"></path><use xlink:href="#a"/><use/>'
        );
    } );

    it( "should reject when a transform fails", async () =>
    {
        await assert.rejects( run( script, { scriptTransform: ( content, done ) => done( new Error( "failed" ) ) } ), { message: "failed" } );
    } );

    it( "should support a pattern as the inline attribute", async () =>
    {
        assert.equal( await run( '<a data-(x) data-y y="data-y">1</a>', { inlineAttribute: "data-(?:\\(x\\)|y)" } ), '<a y="data-y">1</a>' );
    } );

    it( "should not slow down with the square of the length", { timeout: 10000 }, async () =>
    {
        const repeated = [ "<a ", '<a x="', "<!--<a b='-->", '<script src="a.js">', "<title>x</title>", "<title><textarea>", "<svg>", "<!x", "</" ];
        await Promise.all( repeated.map( ( text ) => run( text.repeat( 100000 ) + img ) ) );
        await run( `<!--${ '<script src="a.js">'.repeat( 100000 ) }-->` );
        await run( `<a ${ "data-inline ".repeat( 100000 ) }>` );
    } );
} );

describe( "css", function()
{
    it( "should inline local urls", function( t, done )
    {
        var expected = readFile( "test/cases/css_out.css" );

        inline.css( {
                fileContent: readFile( "test/cases/css.css" ),
                relativeTo: "test/cases/",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should inline remote urls", function( t, done )
    {
        var expected = readFile( "test/cases/css-remote_out.css" );

        inline.css( {
                fileContent: readFile( "test/cases/css-remote.css" ),
                relativeTo: "test/cases/",
                images: true
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should rebase local urls", function( t, done )
    {
        var expected = readFile( "test/cases/css-rebase_out.css" );

        inline.css( {
                fileContent: readFile( "test/cases/css-rebase.css" ),
                rebaseRelativeTo: "assets",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should rebase local urls relative to a remote url", function( t, done )
    {
        inline.css( {
                fileContent: "a{background:url(../img/a.png)}b{background:url(//cdn.example.com/b.png)}",
                rebaseRelativeTo: "https://example.com/css/style.css",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, "a{background:url(\"https://example.com/img/a.png\")}b{background:url(//cdn.example.com/b.png)}", done );
            }
        );
    } );

    it( "should keep rebased urls protocol-relative", function( t, done )
    {
        inline.css( {
                fileContent: "a{background:url(../img/a.png)}",
                rebaseRelativeTo: "//example.com/css/style.css",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, "a{background:url(\"//example.com/img/a.png\")}", done );
            }
        );
    } );

    it( "should leave urls as-is when the remote url they are relative to is invalid", function( t, done )
    {
        var content = "a{background:url(img.png)}";

        inline.css( {
                fileContent: content,
                rebaseRelativeTo: "https://exa mple.com/css/",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, content, done );
            }
        );
    } );
} );

describe( "escaping", () =>
{
    const inlineWith = ( method, fileContent, resources ) => new Promise( ( resolve, reject ) =>
    {
        inline[ method ]( {
            fileContent,
            relativeTo: "http://example.com/",
            requestResource: ( { uri }, callback ) => callback( null, resources[ uri.replace( "http://example.com/", "" ) ] )
        }, ( err, result ) => err ? reject( err ) : resolve( result ) );
    } );

    it( "should not let stylesheets close the <style> tag", async () =>
    {
        const result = await inlineWith( "html", '<link rel="stylesheet" href="a.css">', {
            "a.css": 'a{content:"</style>"}</STYLE ><img>'
        } );

        assert.equal( result, '<style>\na{content:"<\\/style>"}<\\/STYLE ><img>\n</style>' );
    } );

    it( "should not let data uris close the src attribute", async () =>
    {
        const result = await inlineWith( "html", '<img src="a.png">', { "a.png": 'data:x" onerror="y<b>;base64,AAAA' } );

        assert.equal( result, '<img src="data:x&quot; onerror=&quot;y&lt;b>;base64,AAAA" />' );
    } );

    it( "should not inline tags inside data uris", async () =>
    {
        const result = await inlineWith( "html", "<img src=\"a.png\"><img src='b.png'>", {
            "a.png": "data:<img src='b.png'>",
            "b.png": "data:b"
        } );

        assert.equal( result, '<img src="data:&lt;img src=\'b.png\'>" /><img src="data:b" />' );
    } );

    it( "should not let data uris close url()", async () =>
    {
        const result = await inlineWith( "css", "a{background:url(a.png)}", { "a.png": 'data:x\\");}b{c:d}' } );

        assert.equal( result, 'a{background:url("data:x\\\\\\"\\);}b{c:d}")}' );
    } );
} );

describe( "invalid remote urls", function()
{
    var content = "<img src=\"http://[invalid/a.png\" />";

    it( "should skip them when not strict", function( t, done )
    {
        inline.html( {
                fileContent: content,
                images: true,
                relativeTo: "https://example.com/"
            },
            function( err, result )
            {
                testEquality( err, result, content, done );
            }
        );
    } );

    it( "should pass the error up when strict", function( t, done )
    {
        inline.html( {
                fileContent: content,
                images: true,
                relativeTo: "https://example.com/",
                strict: true
            },
            function( err )
            {
                assert.equal( err.code, "ERR_INVALID_URL" );
                done();
            }
        );
    } );
} );

describe( "util", function()
{

    describe( "#escapeSpecialChars", function()
    {
        it( "should escape special regex characters in a string", function()
        {

            var str = "http://fonts.googleapis.com/css?family=Open+Sans";
            var expected = "http:\\/\\/fonts\\.googleapis\\.com\\/css\\?family=Open\\+Sans";

            var result = util.escapeSpecialChars( str );
            var regex = new RegExp( result, "g" );

            assert.equal( result, expected );
            assert.equal( str.match( regex ).length, 1 );

        } );
    } );

    describe( "#resolveUrl", function()
    {
        it( "should resolve urls like url.resolve() did", function()
        {
            [
                [ "https://example.com/css/", "../img/a.png", "https://example.com/img/a.png" ],
                [ "https://example.com/css/style.css?v=1", "a.png?x=1&y=2", "https://example.com/css/a.png?x=1&y=2" ],
                [ "https://example.com/css/", "/a.png", "https://example.com/a.png" ],
                [ "https://example.com/css/", "https://other.com/a.png", "https://other.com/a.png" ],
                [ "http://example.com/css/", "//other.com/a.png", "http://other.com/a.png" ],
                [ "test/cases/", "https://other.com/a.png", "https://other.com/a.png" ],
                [ "", "//other.com/a.png", "//other.com/a.png" ],
                [ "//example.com/css/", "a.png", "//example.com/css/a.png" ],
                [ "//example.com/css/", "https://other.com/a.png", "https://other.com/a.png" ]
            ].forEach( function( testCase )
            {
                assert.equal( util.resolveUrl( testCase[ 0 ], testCase[ 1 ] ), testCase[ 2 ], testCase.join( " + " ) );
            } );
        } );

        it( "should throw for urls that can't be parsed", function()
        {
            assert.throws( function() { util.resolveUrl( "https://exa mple.com/", "a.png" ); }, { code: "ERR_INVALID_URL" } );
            assert.throws( function() { util.resolveUrl( "", "http://[invalid/a.png" ); }, { code: "ERR_INVALID_URL" } );
        } );
    } );

} );
