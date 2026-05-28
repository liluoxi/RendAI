package demo.aibrowser.service;

import demo.aibrowser.model.Order;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class OrderService {
    private final List<Order> orders = new ArrayList<Order>();

    public OrderService() {
        orders.add(new Order("ORD-1001", "\u4e0a\u6d77\u661f\u6cb3\u8d38\u6613", "paid", new BigDecimal("2380.50"), "2026-05-20T10:12:00+08:00"));
        orders.add(new Order("ORD-1002", "\u5317\u4eac\u660e\u5ddd\u79d1\u6280", "pending", new BigDecimal("980.00"), "2026-05-21T15:28:00+08:00"));
        orders.add(new Order("ORD-1003", "\u676d\u5dde\u4e91\u6808\u98df\u54c1", "shipped", new BigDecimal("12888.00"), "2026-05-22T09:05:00+08:00"));
        orders.add(new Order("ORD-1004", "\u6210\u90fd\u9752\u6850\u5546\u8d38", "paid", new BigDecimal("468.90"), "2026-05-23T18:44:00+08:00"));
    }

    public List<Order> list(String status, int page) {
        List<Order> result = new ArrayList<Order>();
        for (Order order : orders) {
            if (status == null || status.length() == 0 || status.equals(order.getStatus())) {
                result.add(order);
            }
        }
        return result;
    }

    public int count(String status) {
        return list(status, 1).size();
    }

    public Order ship(String id) {
        Order order = get(id);
        order.setStatus("shipped");
        return order;
    }

    public Order get(String id) {
        for (Order order : orders) {
            if (order.getId().equals(id)) {
                return order;
            }
        }
        throw new IllegalArgumentException("Order not found: " + id);
    }

    public Map<String, Object> stats() {
        int pending = count("pending");
        int paid = count("paid");
        int shipped = count("shipped");
        BigDecimal totalAmount = BigDecimal.ZERO;
        for (Order order : orders) {
            totalAmount = totalAmount.add(order.getAmount());
        }

        List<Map<String, Object>> items = new ArrayList<Map<String, Object>>();
        items.add(metric("totalOrders", "\u8ba2\u5355\u603b\u6570", orders.size()));
        items.add(metric("pendingOrders", "\u5f85\u652f\u4ed8\u8ba2\u5355", pending));
        items.add(metric("paidOrders", "\u5df2\u652f\u4ed8\u8ba2\u5355", paid));
        items.add(metric("shippedOrders", "\u5df2\u53d1\u8d27\u8ba2\u5355", shipped));
        items.add(metric("totalAmount", "\u8ba2\u5355\u603b\u91d1\u989d", totalAmount));

        Map<String, Object> response = new LinkedHashMap<String, Object>();
        response.put("items", items);
        response.put("totalAmount", totalAmount);
        return response;
    }

    private Map<String, Object> metric(String key, String label, Object value) {
        Map<String, Object> item = new LinkedHashMap<String, Object>();
        item.put("key", key);
        item.put("label", label);
        item.put("value", value);
        return item;
    }
}

