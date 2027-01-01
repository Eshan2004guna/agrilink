package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.CategoryRequest;
import lk.agrilink.backend.dto.CategoryResponse;
import lk.agrilink.backend.entity.Category;
import lk.agrilink.backend.entity.User;
import lk.agrilink.backend.entity.UserRole;
import lk.agrilink.backend.entity.UserStatus;
import lk.agrilink.backend.exception.ApiException;
import lk.agrilink.backend.exception.BadRequestException;
import lk.agrilink.backend.exception.ConflictException;
import lk.agrilink.backend.exception.ForbiddenException;
import lk.agrilink.backend.repository.CategoryRepository;
import lk.agrilink.backend.repository.ProductRepository;
import lk.agrilink.backend.entity.ProductStatus;
import lk.agrilink.backend.repository.CropRepository;
import lk.agrilink.backend.repository.UserRepository;
import lk.agrilink.backend.security.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.UUID;

@Service
public class CategoryService {
    private final CategoryRepository categories;
    private final CropRepository crops;
    private final UserRepository users;
    private final ProductRepository products;
    private final AdminAuditService audit;
    public CategoryService(CategoryRepository categories, CropRepository crops, UserRepository users, ProductRepository products, AdminAuditService audit) {
        this.audit = audit;
        this.categories = categories;
        this.crops = crops;
        this.users = users;
        this.products = products;
    }

    private void requireAdmin(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof UserPrincipal principal)) {
            throw new ForbiddenException("Authenticated administrator required");
        }
        User user = users.findById(principal.id())
                .orElseThrow(() -> new ForbiddenException("Authenticated account no longer exists"));
        if (user.getRole() != UserRole.ADMIN || user.getStatus() != UserStatus.ACTIVE) {
            throw new ForbiddenException("Active ADMIN account required");
        }
    }

    private Category find(UUID id) {
        return categories.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Category not found"));
    }
    @Transactional(readOnly = true)
    public List<CategoryResponse> listPublic() {
        return categories.findAllByOrderByNameAsc().stream().map(c -> response(c, false)).toList();
    }
    @Transactional(readOnly = true)
    public CategoryResponse getPublic(UUID id) { return response(find(id), false); }

    @Transactional(readOnly = true)
    public List<CategoryResponse> listAdmin(Authentication auth) {
        requireAdmin(auth);
        return categories.findAllByOrderByNameAsc().stream().map(c -> response(c, true)).toList();
    }

    @Transactional
    public CategoryResponse create(Authentication auth, CategoryRequest request) {
        requireAdmin(auth);
        Category category = new Category();
        category.setDescription("");
        category.setIconName("Leaf");
        apply(category, request);
        categories.saveAndFlush(category);
        audit.record(auth,"CATEGORY","Created category",category.getId(),"Category created");
        return response(category, true);
    }

    @Transactional
    public CategoryResponse update(Authentication auth, UUID id, CategoryRequest request) {
        requireAdmin(auth);
        Category category = find(id);
        apply(category, request);
        categories.saveAndFlush(category);
        audit.record(auth,"CATEGORY","Updated category",id,"Category updated");
        return response(category, true);
    }

    @Transactional
    public void delete(Authentication auth, UUID id) {
        requireAdmin(auth);
        Category category = find(id);
        if (crops.countByCategory_Id(id) > 0) {
            throw new ConflictException("Category is assigned to crop records; reassign them before deleting");
        }
        if (products.countByCategory_Id(id) > 0) throw new ConflictException("Category is assigned to product listings; reassign them before deleting");
        categories.delete(category);
        categories.flush(); // FK also protects against concurrent crop creation.
        audit.record(auth,"CATEGORY","Deleted category",id,"Category deleted");
    }

    private void apply(Category category, CategoryRequest request) {
        String name = request.name() == null ? category.getName() : request.name();
        if (name == null || name.isBlank()) throw new BadRequestException("Category name is required");
        String key = Category.key(name);
        if (key.length() > 100) throw new BadRequestException("Category name is too long");
        categories.findByNameKey(key).ifPresent(existing -> {
            if (!existing.getId().equals(category.getId())) throw new ConflictException("A category with this name already exists");
        });
        category.setName(name);
        if (request.description() != null) category.setDescription(request.description().trim());
        if (request.iconName() != null) category.setIconName(request.iconName());
    }

    private CategoryResponse response(Category category, boolean includeCount) {
        return new CategoryResponse(category.getId(), category.getName(), category.getDescription(),
                category.getIconName(), includeCount ? crops.countByCategory_Id(category.getId()) : null,
                includeCount ? products.countByCategory_Id(category.getId())
                  : products.countVisibleByCategory(category.getId(), ProductStatus.ARCHIVED, UserStatus.ACTIVE, UserRole.FARMER));
    }
}
