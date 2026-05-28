package demo.aibrowser.controller;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PageController {
    @GetMapping(value = {
            "/",
            "/orders",
            "/orders/{id}",
            "/order-stats",
            "/customers",
            "/customers/{id}",
            "/products",
            "/shipments",
            "/payments"
    }, produces = MediaType.TEXT_HTML_VALUE)
    public String shell() {
        return "<!doctype html>"
                + "<html lang=\"zh-CN\">"
                + "<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<title>AI Browser Demo Backend</title>"
                + "<style>body{font-family:Arial,sans-serif;margin:0;background:#f6f7f9;color:#172033}"
                + ".shell{max-width:720px;margin:80px auto;padding:24px;background:white;border:1px solid #d8dee8;border-radius:8px}"
                + "code{background:#eef2f7;padding:2px 5px;border-radius:4px}</style></head>"
                + "<body><main class=\"shell\"><h1>\u8ba2\u5355\u7cfb\u7edf\u540e\u7aef</h1>"
                + "<p>\u8fd9\u4e2a\u9875\u9762\u672c\u8eab\u6ca1\u6709\u4e1a\u52a1\u524d\u7aef\u3002Chrome \u63d2\u4ef6\u4f1a\u8bfb\u53d6 <code>/.well-known/ai-browser/manifest.json</code> \u5e76\u6e32\u67d3\u4e1a\u52a1 UI\u3002</p>"
                + "<p>\u5982\u679c\u6ca1\u6709\u5b89\u88c5\u63d2\u4ef6\uff0c\u4f60\u770b\u5230\u7684\u5c31\u662f\u8fd9\u4e2a\u540e\u7aef\u5360\u4f4d\u9875\u3002</p>"
                + "</main></body></html>";
    }
}

