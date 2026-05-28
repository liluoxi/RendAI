package demo.aibrowser.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
public class ManifestController {
    @GetMapping("/.well-known/ai-browser/manifest.json")
    public Map<String, Object> manifest() {
        Map<String, Object> root = new LinkedHashMap<String, Object>();
        root.put("version", "1.0");
        root.put("apiBase", "http://localhost:8080/api");
        root.put("auth", mapOf("type", "cookie"));
        root.put("site", mapOf(
                "name", "订单管理系统",
                "description", "用于管理订单、客户、商品、发货和支付记录"
        ));
        root.put("theme", mapOf(
                "mode", "light",
                "primaryColor", "#2563eb",
                "density", "compact"
        ));
        root.put("routes", Arrays.asList(
                route("/orders", "订单管理", "resource.list", "order", "展示订单列表，支持状态筛选、行操作和跳转到统计页", Arrays.asList("filter", "rowActions", "navigation"), "listOrders", "shipOrder"),
                route("/customers", "客户管理", "resource.list", "customer", "展示客户列表，支持打开客户详情", Arrays.asList("navigation"), "listCustomers"),
                route("/customers/{id}", "客户详情", "resource.detail", "customer", "展示单个客户的详细信息，并提供返回客户列表的入口", Arrays.asList("navigation"), "getCustomer"),
                route("/products", "商品目录", "resource.list", "product", "展示商品列表、库存和价格", Arrays.asList("navigation"), "listProducts"),
                route("/shipments", "发货跟踪", "resource.list", "shipment", "展示发货任务和物流状态", Arrays.asList("navigation"), "listShipments"),
                route("/payments", "支付记录", "resource.list", "payment", "展示支付记录和结算状态", Arrays.asList("navigation"), "listPayments"),
                route("/orders/{id}", "订单详情", "resource.detail", "order", "展示单个订单的详细信息，并提供返回订单管理的入口", Arrays.asList("navigation"), "getOrder"),
                route("/order-stats", "订单统计", "resource.list", "orderMetric", "展示订单汇总指标，并提供返回订单管理的入口", Arrays.asList("navigation"), "getOrderStats")
        ));

        Map<String, Object> apis = new LinkedHashMap<String, Object>();
        apis.put("listOrders", mapOf(
                "method", "GET",
                "path", "/orders",
                "description", "查询订单列表",
                "params", mapOf(
                        "status", mapOf("type", "string", "enum", Arrays.asList("pending", "paid", "shipped"), "description", "订单状态"),
                        "page", mapOf("type", "number", "description", "页码")
                ),
                "response", listResponse("订单行数据")
        ));
        apis.put("shipOrder", mapOf(
                "method", "POST",
                "path", "/orders/{id}/ship",
                "description", "将订单标记为已发货，应在订单列表每一行渲染为操作按钮",
                "params", mapOf("id", mapOf("type", "string", "description", "订单号，来自当前行的 id 字段")),
                "action", mapOf(
                        "scope", "row",
                        "label", "发货",
                        "confirm", "确认将该订单标记为已发货吗？",
                        "visibleWhen", mapOf("field", "status", "equals", "paid")
                ),
                "dangerous", true,
                "confirmRequired", true,
                "response", objectResponse("发货操作结果")
        ));
        apis.put("getOrder", mapOf(
                "method", "GET",
                "path", "/orders/{id}",
                "description", "按订单号查询订单详情",
                "params", mapOf("id", mapOf("type", "string", "description", "订单号")),
                "response", objectResponse("订单详情")
        ));
        apis.put("getOrderStats", mapOf(
                "method", "GET",
                "path", "/orders/stats",
                "description", "获取订单统计指标",
                "response", listResponse("统计指标行数据")
        ));
        apis.put("listCustomers", listApi("/customers", "查询客户列表", "客户行数据"));
        apis.put("getCustomer", mapOf(
                "method", "GET",
                "path", "/customers/{id}",
                "description", "按客户编号查询客户详情",
                "params", mapOf("id", mapOf("type", "string", "description", "客户编号")),
                "response", objectResponse("客户详情")
        ));
        apis.put("listProducts", listApi("/products", "查询商品列表", "商品行数据"));
        apis.put("listShipments", listApi("/shipments", "查询发货任务列表", "发货行数据"));
        apis.put("listPayments", listApi("/payments", "查询支付记录列表", "支付行数据"));
        root.put("apis", apis);
        return root;
    }

    private Map<String, Object> route(String path, String title, String pageType, String entity, String intent, Iterable<String> features, String... apis) {
        return mapOf(
                "path", path,
                "title", title,
                "pageType", pageType,
                "entity", entity,
                "intent", intent + "。页面需要提供返回首页（/orders）的按钮或导航入口",
                "apis", Arrays.asList(apis),
                "features", features
        );
    }

    private Map<String, Object> listApi(String path, String description, String rowDescription) {
        return mapOf(
                "method", "GET",
                "path", path,
                "description", description,
                "response", listResponse(rowDescription)
        );
    }

    private Map<String, Object> listResponse(String rowDescription) {
        return mapOf(
                "type", "object",
                "properties", mapOf(
                        "items", mapOf("type", "array", "description", rowDescription),
                        "total", mapOf("type", "number", "description", "总行数")
                )
        );
    }

    private Map<String, Object> objectResponse(String description) {
        return mapOf("type", "object", "description", description);
    }

    private Map<String, Object> mapOf(Object... values) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        for (int i = 0; i < values.length; i += 2) {
            map.put(String.valueOf(values[i]), values[i + 1]);
        }
        return map;
    }
}
