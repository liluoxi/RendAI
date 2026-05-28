package demo.aibrowser.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class DemoDataController {
    @GetMapping("/api/customers")
    public Map<String, Object> customers() {
        return list(
                row("id", "CUST-001", "name", "\u4e0a\u6d77\u661f\u6cb3\u8d38\u6613", "level", "\u91d1\u724c", "contact", "\u9648\u7433", "city", "\u4e0a\u6d77"),
                row("id", "CUST-002", "name", "\u5317\u4eac\u660e\u5ddd\u79d1\u6280", "level", "\u94f6\u724c", "contact", "\u738b\u51ef", "city", "\u5317\u4eac"),
                row("id", "CUST-003", "name", "\u676d\u5dde\u4e91\u6808\u98df\u54c1", "level", "\u91d1\u724c", "contact", "\u8d75\u7c73", "city", "\u676d\u5dde")
        );
    }

    @GetMapping("/api/customers/{id}")
    public Map<String, Object> customer(@PathVariable("id") String id) {
        for (Map<String, Object> customer : items(customers())) {
            if (id.equals(customer.get("id"))) {
                return customer;
            }
        }
        throw new IllegalArgumentException("Customer not found: " + id);
    }

    @GetMapping("/api/products")
    public Map<String, Object> products() {
        return list(
                row("sku", "SKU-1001", "name", "\u5de5\u4e1a\u4f20\u611f\u5668", "category", "\u786c\u4ef6", "stock", 128, "price", new BigDecimal("299.00")),
                row("sku", "SKU-1002", "name", "\u667a\u80fd\u7f51\u5173", "category", "\u786c\u4ef6", "stock", 42, "price", new BigDecimal("899.00")),
                row("sku", "SKU-1003", "name", "\u7ef4\u62a4\u670d\u52a1\u5957\u9910", "category", "\u670d\u52a1", "stock", 999, "price", new BigDecimal("199.00"))
        );
    }

    @GetMapping("/api/shipments")
    public Map<String, Object> shipments() {
        return list(
                row("id", "SHP-9001", "orderId", "ORD-1003", "carrier", "\u987a\u4e30\u901f\u8fd0", "status", "\u8fd0\u8f93\u4e2d", "eta", "2026-05-28"),
                row("id", "SHP-9002", "orderId", "ORD-1001", "carrier", "\u4eac\u4e1c\u7269\u6d41", "status", "\u5f85\u63fd\u6536", "eta", "2026-05-29")
        );
    }

    @GetMapping("/api/payments")
    public Map<String, Object> payments() {
        return list(
                row("id", "PAY-7001", "orderId", "ORD-1001", "channel", "\u94f6\u884c\u8f6c\u8d26", "status", "\u5df2\u7ed3\u7b97", "amount", new BigDecimal("2380.50")),
                row("id", "PAY-7002", "orderId", "ORD-1003", "channel", "\u652f\u4ed8\u5b9d", "status", "\u5df2\u7ed3\u7b97", "amount", new BigDecimal("12888.00")),
                row("id", "PAY-7003", "orderId", "ORD-1002", "channel", "\u5fae\u4fe1\u652f\u4ed8", "status", "\u5f85\u652f\u4ed8", "amount", new BigDecimal("980.00"))
        );
    }

    private Map<String, Object> list(Map<String, Object>... rows) {
        Map<String, Object> response = new LinkedHashMap<String, Object>();
        response.put("items", Arrays.asList(rows));
        response.put("total", rows.length);
        return response;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> items(Map<String, Object> response) {
        return (List<Map<String, Object>>) response.get("items");
    }

    private Map<String, Object> row(Object... values) {
        Map<String, Object> map = new LinkedHashMap<String, Object>();
        for (int i = 0; i < values.length; i += 2) {
            map.put(String.valueOf(values[i]), values[i + 1]);
        }
        return map;
    }
}
