package demo.aibrowser.controller;

import demo.aibrowser.model.Order;
import demo.aibrowser.service.OrderService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class OrderController {
    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping("/api/orders")
    public Map<String, Object> listOrders(
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "page", defaultValue = "1") int page) {
        List<Order> items = orderService.list(status, page);
        Map<String, Object> response = new LinkedHashMap<String, Object>();
        response.put("items", items);
        response.put("total", orderService.count(status));
        response.put("page", page);
        return response;
    }

    @GetMapping("/api/orders/stats")
    public Map<String, Object> orderStats() {
        return orderService.stats();
    }

    @PostMapping("/api/orders/{id}/ship")
    public Order shipOrder(@PathVariable("id") String id) {
        return orderService.ship(id);
    }

    @GetMapping("/api/orders/{id}")
    public Order getOrder(@PathVariable("id") String id) {
        return orderService.get(id);
    }
}
